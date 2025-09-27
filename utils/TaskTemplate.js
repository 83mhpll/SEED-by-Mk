require('dotenv').config();
const BaseManager = require('./BaseManager');
const ProxyManager = require('./ProxyManager');
const UserAgentManager = require('./userAgentManager');
const { ethers } = require('ethers');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { HttpsProxyAgent } = require('https-proxy-agent');
const { SocksProxyAgent } = require('socks-proxy-agent');
const { getEIP1559GasConfig } = require('../configs/config');

/**
 * TaskTemplate - Standard template for creating new blockchain tasks
 * 
 * HOW TO USE:
 * 1. Copy this file to interact/YourNewTaskManager.js
 * 2. Change class name from TaskTemplate to YourNewTaskManager
 * 3. Update constructor with your contract details
 * 4. Implement your specific task logic in processWalletTask()
 * 5. Add to main.js menu
 * 6. Add TASK_X=true to .env
 */
class TaskTemplate extends BaseManager {
    constructor(privateKeys, selectNetwork, selectPrivateKey) {
        super(privateKeys, selectNetwork, selectPrivateKey);
        
        // 🔧 CUSTOMIZE THESE VALUES FOR YOUR TASK
        this.taskName = 'Template Task';
        this.taskEmoji = '🎯';
        this.contractAddress = '0x0000000000000000000000000000000000000000'; // Change this
        this.functionName = 'yourFunction'; // Change this
        
        // 📋 CONTRACT ABI - Add your contract's ABI here
        this.contractABI = [
            {
                "inputs": [],
                "name": "yourFunction",
                "outputs": [],
                "stateMutability": "nonpayable",
                "type": "function"
            }
            // Add more ABI entries as needed
        ];
        
                 // 📊 TASK CONFIGURATION
        this.gasLimit = 150000; // Adjust as needed
        this.maxRetries = 3;
        
        // 🌐 Proxy Management
        this.proxyManager = new ProxyManager();
        
        // 🔍 User Agent Management
        this.userAgentManager = new UserAgentManager();
        
        // 🔄 Batch processing size
        this.threadSize = parseInt(process.env.THREAD_SIZE) || 5;
        
        // 📊 Real-time progress tracking
        this.completedTasks = 0;
        this.totalTasks = 0;
        this.successfulTasks = 0;
        this.failedTasks = 0;
        
        // 📁 Result mapping file (optional - customize for your task)
        this.resultMappingFile = path.join(__dirname, '..', 'data', `${this.taskName.toLowerCase().replace(/\s+/g, '_')}_results.json`);
        this.taskResults = this.loadResultMapping();
    }

    /**
     * 📁 Load existing result mapping from file
     */
    loadResultMapping() {
        try {
            // Ensure data directory exists
            const dataDir = path.dirname(this.resultMappingFile);
            if (!fs.existsSync(dataDir)) {
                fs.mkdirSync(dataDir, { recursive: true });
            }
            
            if (fs.existsSync(this.resultMappingFile)) {
                const data = fs.readFileSync(this.resultMappingFile, 'utf8');
                const parsed = JSON.parse(data);
                console.log(`📁 Loaded ${Object.keys(parsed).length} wallet results from mapping file`);
                return parsed;
            }
        } catch (error) {
            console.log(`❌ Error loading result mapping: ${error.message}`);
        }
        return {};
    }

    /**
     * 💾 Save result mapping to file
     */
    saveResultMapping() {
        try {
            fs.writeFileSync(this.resultMappingFile, JSON.stringify(this.taskResults, null, 2));
            console.log(`💾 Saved ${Object.keys(this.taskResults).length} wallet results to mapping file`);
        } catch (error) {
            console.log(`❌ Error saving result mapping: ${error.message}`);
        }
    }

    /**
     * 🌐 Create HTTP agent with proxy
     */
    createProxyAgent(proxy) {
        if (!proxy) return null;
        
        try {
            if (proxy.protocol === 'socks5') {
                return new SocksProxyAgent(proxy.raw);
            } else {
                return new HttpsProxyAgent(proxy.raw);
            }
        } catch (error) {
            console.log(`❌ Error creating proxy agent: ${error.message}`);
            return null;
        }
    }

    /**
     * 🌐 Get current IP address through proxy
     */
    async getCurrentIP(proxy = null, walletAddress = null) {
        try {
            const agent = this.createProxyAgent(proxy);
            const userAgent = walletAddress ? 
                this.userAgentManager.getUserAgentForWallet(walletAddress) : 
                this.userAgentManager.generateRealisticUserAgent();
                
            const config = {
                timeout: 10000,
                headers: {
                    'User-Agent': userAgent
                }
            };
            
            if (agent) {
                config.httpsAgent = agent;
                config.httpAgent = agent;
            }
            
            const response = await axios.get('https://api.ipify.org/', config);
            return response.data || 'Unknown';
        } catch (error) {
            return proxy ? `Proxy:${proxy.host}` : 'Direct';
        }
    }

    /**
     * ⛽ Estimate gas limit with 20% buffer
     */
    async estimateGasWithBuffer(contract, functionName, params = [], overrides = {}) {
        try {
            console.log(`⛽ Estimating gas for ${functionName}...`);
            
            // Estimate gas limit from the network
            const estimatedGas = await contract[functionName].estimateGas(...params, overrides);
            
            // Add 20% buffer to the estimated gas
            const gasWithBuffer = (estimatedGas * 120n) / 100n;
            
            console.log(`📊 Gas estimation: ${estimatedGas.toString()} wei`);
            console.log(`📈 Gas with 20% buffer: ${gasWithBuffer.toString()} wei`);
            
            return gasWithBuffer;
            
        } catch (error) {
            console.log(`⚠️ Gas estimation failed: ${error.message}`);
            console.log(`🔄 Using fallback gas limit: ${this.gasLimit}`);
            return BigInt(this.gasLimit);
        }
    }

    /**
     * 💰 Check wallet balance and validate sufficient funds for transaction
     */
    async checkWalletBalance(wallet, provider, estimatedGas, gasConfig, index) {
        try {
            const balance = await provider.getBalance(wallet.address);
            
            // Calculate total gas cost based on transaction type
            let totalGasCost;
            if (gasConfig.type === 2) {
                // EIP-1559: use maxFeePerGas
                totalGasCost = estimatedGas * gasConfig.maxFeePerGas;
            } else {
                // Legacy: use gasPrice
                totalGasCost = estimatedGas * gasConfig.gasPrice;
            }
            
            const balanceETH = ethers.formatEther(balance);
            const gasCostETH = ethers.formatEther(totalGasCost);
            
            console.log(`[${index}] 💰 Wallet Balance: ${balanceETH} ETH`);
            console.log(`[${index}] ⛽ Required Gas Cost: ${gasCostETH} ETH`);
            
            if (balance < totalGasCost) {
                const shortfall = ethers.formatEther(totalGasCost - balance);
                console.log(`[${index}] ❌ INSUFFICIENT FUNDS: Need ${shortfall} ETH more`);
                return {
                    sufficient: false,
                    balance: balanceETH,
                    required: gasCostETH,
                    shortfall: shortfall
                };
            }
            
            console.log(`[${index}] ✅ Sufficient balance for transaction`);
            return {
                sufficient: true,
                balance: balanceETH,
                required: gasCostETH
            };
            
        } catch (error) {
            console.log(`[${index}] ⚠️ Balance check failed: ${error.message}`);
            // If balance check fails, assume insufficient (safer approach)
            return {
                sufficient: false,
                balance: '0.0',
                required: 'Unknown',
                error: error.message
            };
        }
    }

    /**
     * 🎯 IMPLEMENT YOUR TASK LOGIC HERE
     * This is where you put your specific blockchain interaction
     */
    async processWalletTask(wallet, provider, index) {
        const walletAddress = wallet.address;
        let proxy = null;
        let currentIP = 'Direct';
        
        try {
            // Pre-delay at the start of each task (including first wallet)
            const minDelay = parseInt(process.env.WALLET_DELAY_MIN) || 1000;
            const maxDelay = parseInt(process.env.WALLET_DELAY_MAX) || 5000;
            const delay = Math.floor(Math.random() * (maxDelay - minDelay)) + minDelay;
            console.log(`[${index}] ⏳ Pre-delay: ${delay}ms`);
            await new Promise(resolve => setTimeout(resolve, delay));
            
            // Get unique proxy for this wallet (proxy already used for provider)
            proxy = this.proxyManager.getProxyForWallet(walletAddress);
            if (proxy) {
                console.log(`[${index}] 🌐 Using proxy: ${proxy.displayName} (RPC + HTTP)`);
                currentIP = await this.getCurrentIP(proxy);
            } else {
                console.log(`[${index}] ⚠️ No proxy available, using direct connection`);
                currentIP = await this.getCurrentIP();
            }
            
            // Log with IP information
            console.log(`[${index}][${walletAddress}][${currentIP}]`);
            
            const contract = new ethers.Contract(this.contractAddress, this.contractABI, wallet.connect(provider));
            
            // 🔧 Get real gas prices from MegaETH network (NO HARDCODED VALUES)
            console.log(`⛽ Fetching real gas prices from MegaETH network...`);
            const gasConfig = await getEIP1559GasConfig(provider);
            
            // Display the actual gas configuration fetched from network
            if (gasConfig.type === 2) {
                console.log(`✅ Using EIP-1559 (Type 2) transaction`);
                console.log(`   💰 maxFeePerGas: ${gasConfig.maxFeePerGas.toString()} wei`);
                console.log(`   🚀 maxPriorityFeePerGas: ${gasConfig.maxPriorityFeePerGas.toString()} wei`);
            } else {
                console.log(`✅ Using Legacy (Type 0) transaction`);
                console.log(`   💰 gasPrice: ${gasConfig.gasPrice.toString()} wei`);
            }
            
            // ⛽ Estimate gas limit from chain with 20% buffer
            const estimatedGas = await this.estimateGasWithBuffer(contract, this.functionName, [], gasConfig);
            
            // 🔧 CUSTOMIZE: Replace this with your actual contract call
            const txParams = {
                gasLimit: estimatedGas,
                ...gasConfig
            };
            
            console.log(`📝 Sending transaction with estimated gas limit: ${estimatedGas.toString()}...`);
            const tx = await contract[this.functionName](txParams);

            console.log(`📝 Transaction sent: ${tx.hash}`);
            const receipt = await tx.wait();
            
            if (receipt.status === 1) {
                console.log(`✅ ${this.taskName} completed successfully!`);
                this.successfulTasks++;
                
                // Mark proxy as successful
                if (proxy) {
                    this.proxyManager.markProxyAsSuccessful(proxy);
                }
                
                // Record successful result
                this.taskResults[walletAddress] = {
                    success: true,
                    timestamp: Date.now(),
                    proxy: proxy ? proxy.displayName : 'Direct',
                    proxyId: proxy ? proxy.id : null,
                    ip: currentIP,
                    txHash: tx.hash
                };
                
                this.completedTasks++;
                console.log(`[${index}] ✅ Task completed successfully (${this.completedTasks}/${this.totalTasks})`);
                
                return { 
                    success: true, 
                    txHash: tx.hash,
                    walletAddress: walletAddress,
                    proxy: proxy ? proxy.displayName : 'Direct',
                    ip: currentIP
                };
            } else {
                throw new Error(`Transaction failed with status: ${receipt.status}`);
            }
        } catch (error) {
            console.log(`❌ Error in ${this.taskName}: ${error.message}`);
            this.failedTasks++;
            
            // Mark proxy as failed if error is proxy-related
            if (proxy && (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT' || error.code === 'ENOTFOUND')) {
                this.proxyManager.markProxyAsFailed(proxy, error.message);
            }
            
            // Record failed result
            this.taskResults[walletAddress] = {
                success: false,
                timestamp: Date.now(),
                proxy: proxy ? proxy.displayName : 'Direct',
                proxyId: proxy ? proxy.id : null,
                ip: currentIP,
                error: error.message
            };
            
            this.completedTasks++;
            console.log(`[${index}] ❌ Task failed: ${error.message} (${this.completedTasks}/${this.totalTasks})`);
            
            return { 
                success: false, 
                error: error.message,
                walletAddress: walletAddress,
                proxy: proxy ? proxy.displayName : 'Direct',
                ip: currentIP
            };
        }
    }

    /**
     * 🌐 Create RPC provider with proxy support
     */
    createProviderWithProxy(proxy) {
        const rpcUrl = process.env.RPC_URL || 'https://carrot.megaeth.com/rpc';
        
        if (!proxy) {
            return new ethers.JsonRpcProvider(rpcUrl);
        }
        
        try {
            const agent = this.createProxyAgent(proxy);
            
            // Create provider with proxy agent
            const provider = new ethers.JsonRpcProvider({
                url: rpcUrl,
                fetchOptions: {
                    agent: agent
                }
            });
            
            console.log(`🌐 RPC provider using proxy: ${proxy.displayName}`);
            return provider;
            
        } catch (error) {
            console.log(`⚠️ Failed to create proxy provider, using direct: ${error.message}`);
            return new ethers.JsonRpcProvider(rpcUrl);
        }
    }

    /**
     * 🔍 OPTIONAL: Add pre-task checks (like checking if wallet already completed task)
     */
    async checkWalletEligibility(wallet, provider) {
        try {
            // 🔧 CUSTOMIZE: Add your eligibility check logic here
            // Example: Check if wallet already completed the task
            // const contract = new ethers.Contract(this.contractAddress, this.contractABI, provider);
            // const hasCompleted = await contract.hasCompleted(wallet.address);
            // return !hasCompleted;
            
            return true; // Default: all wallets are eligible
        } catch (error) {
            console.log(`❌ Error checking eligibility for ${wallet.address}: ${error.message}`);
            return true; // Default to eligible on error
        }
    }

    /**
     * 🚀 Process single wallet wrapper for parallel execution
     */
    async processSingleWallet(privateKey, index) {
        try {
            const wallet = new ethers.Wallet(privateKey);
            const walletAddress = wallet.address;
            
            // Get proxy for this wallet
            const proxy = this.proxyManager.getProxyForWallet(walletAddress);
            
            // Create provider with proxy support
            const provider = this.createProviderWithProxy(proxy);
            
            // Check eligibility first
            const isEligible = await this.checkWalletEligibility(wallet, provider);
            
            if (!isEligible) {
                this.completedTasks++;
                console.log(`[${index}] ⏰ Wallet not eligible - skipping (${this.completedTasks}/${this.totalTasks})`);
                return {
                    success: false,
                    skipped: true,
                    error: 'Wallet not eligible',
                    walletAddress: wallet.address
                };
            }
            
            // Process this wallet with pre-delay
            const result = await this.processWalletTask(wallet, provider, index);
            return result;
            
        } catch (error) {
            this.completedTasks++;
            console.log(`[${index}] ❌ Wallet processing error: ${error.message} (${this.completedTasks}/${this.totalTasks})`);
            return {
                success: false,
                error: error.message,
                walletAddress: new ethers.Wallet(privateKey).address
            };
        }
    }

    /**
     * 🔄 Process wallets in batches
     */
    async processWalletsInBatches(privateKeys) {
        const results = [];
        const totalWallets = privateKeys.length;
        
        // Process wallets in batches of THREAD_SIZE
        for (let i = 0; i < totalWallets; i += this.threadSize) {
            const batch = privateKeys.slice(i, i + this.threadSize);
            const batchNumber = Math.floor(i / this.threadSize) + 1;
            const totalBatches = Math.ceil(totalWallets / this.threadSize);
            
            console.log(`📦 Processing batch ${batchNumber}/${totalBatches} (${batch.length} wallets)`);
            
            // Process current batch in parallel
            const batchPromises = batch.map((privateKey, batchIndex) => {
                const globalIndex = i + batchIndex + 1;
                return this.processSingleWallet(privateKey, globalIndex);
            });
            
            // Wait for all wallets in current batch to complete
            const batchResults = await Promise.all(batchPromises);
            results.push(...batchResults);
            
            // Add delay between batches (except for the last batch)
            if (i + this.threadSize < totalWallets) {
                const batchDelay = Math.floor(Math.random() * 3000) + 2000; // 2-5 seconds
                console.log(`⏳ Batch delay: ${batchDelay}ms before next batch`);
                await new Promise(resolve => setTimeout(resolve, batchDelay));
            }
        }
        
        return results;
    }

    /**
     * 🔧 HELPER METHODS (Standard implementation - usually no need to change)
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * 🧹 Cleanup function to close all connections and prevent lingering errors
     */
    async cleanup() {
        try {
            // Force garbage collection if available
            if (global.gc) {
                global.gc();
            }
            
            // Add a small delay to allow any pending operations to complete
            await new Promise(resolve => setTimeout(resolve, 2000));
            
            console.log('✅ Cleanup completed');
        } catch (error) {
            console.log('⚠️ Cleanup warning:', error.message);
        }
    }



    /**
     * 📊 Display final summary with enhanced statistics
     */
    async displayFinalSummary(allResults, duration) {
        console.log('\n' + '='.repeat(70));
        console.log(`${this.taskEmoji} ${this.taskName.toUpperCase()} SUMMARY`);
        console.log('='.repeat(70));
        console.log(`⏱️  Duration: ${Math.round(duration / 1000)}s`);
        console.log(`👥 Total Wallets: ${allResults.length}`);
        console.log(`✅ Successfully completed: ${this.successfulTasks}`);
        console.log(`❌ Failed tasks: ${this.failedTasks}`);
        console.log(`📈 Success Rate: ${allResults.length > 0 ? Math.round((this.successfulTasks / allResults.length) * 100) : 0}%`);
        console.log(`🌐 Network: ${process.env.NETWORK_NAME || 'MegaETH Testnet'}`);
        console.log(`🔍 Explorer: ${process.env.EXPLORER_URL || 'https://www.megaexplorer.xyz/'}`);
        console.log(`📋 Contract: ${this.contractAddress}`);
        
        // Show proxy statistics
        const proxyStats = this.proxyManager.getStats();
        console.log(`\n🌐 PROXY STATISTICS:`);
        console.log(`📡 Total Proxies: ${proxyStats.total}`);
        console.log(`✅ Available Proxies: ${proxyStats.available}`);
        console.log(`🚫 Blacklisted Proxies: ${proxyStats.blacklisted}`);
        console.log(`👛 Mapped Wallets: ${proxyStats.mapped_wallets}`);
        
        // Show successful tasks with proxy info
        const successfulResults = allResults.filter(r => r.success && !r.skipped);
        if (successfulResults.length > 0) {
            console.log(`\n✅ SUCCESSFUL TASKS (${successfulResults.length}):`);
            successfulResults.forEach((result, index) => {
                const addr = result.walletAddress;
                console.log(`${index + 1}. ${addr.slice(0, 6)}...${addr.slice(-4)} | Proxy: ${result.proxy} | IP: ${result.ip} | TX: ${result.txHash?.slice(0, 10)}...`);
            });
        }
        
        // Show failed tasks with proxy info (separated by type)
        const failedResults = allResults.filter(r => !r.success && !r.skipped);
        const skippedResults = allResults.filter(r => !r.success && r.skipped);
        
        if (skippedResults.length > 0) {
            console.log(`\n⏭️ SKIPPED WALLETS (${skippedResults.length}):`);
            skippedResults.forEach((result, index) => {
                const addr = result.walletAddress || 'Unknown';
                console.log(`${index + 1}. ${addr.slice(0, 6)}...${addr.slice(-4)} | Reason: ${result.error || 'Unknown'}`);
            });
        }
        
        if (failedResults.length > 0) {
            console.log(`\n❌ FAILED TASKS (${failedResults.length}):`);
            failedResults.forEach((result, index) => {
                const addr = result.walletAddress || 'Unknown';
                console.log(`${index + 1}. ${addr.slice(0, 6)}...${addr.slice(-4)} | Proxy: ${result.proxy} | Error: ${result.error || 'Unknown error'}`);
            });
        }
        
        console.log('='.repeat(70));
        
        if (this.successfulTasks > 0) {
            console.log(`\n🎉 ${this.taskName.toUpperCase()} COMPLETED!`);
            console.log(`📁 Results saved to: ${this.resultMappingFile}`);
        }
    }

    /**
     * 🚀 MAIN EXECUTION FUNCTION (Standard implementation - usually no need to change)
     */
    async run() {
        try {
            const startTime = Date.now();
            console.log(`${this.taskEmoji} Starting ${this.taskName}...`);
            console.log(`🌐 Network: ${process.env.NETWORK_NAME || 'MegaETH Testnet'} (Chain ID: ${process.env.CHAIN_ID || 6342})`);
            console.log(`📋 Contract: ${this.contractAddress}`);
            console.log(`🔍 Explorer: ${process.env.EXPLORER_URL || 'https://www.megaexplorer.xyz/'}/address/${this.contractAddress}`);
            console.log(`👛 Loaded ${this.privateKeys.length} wallets`);
            
            // Display proxy statistics
            const proxyStats = this.proxyManager.getStats();
            console.log(`🌐 Proxies: ${proxyStats.available} available (${proxyStats.blacklisted} blacklisted)`);
            
            // Set total tasks for progress tracking
            this.totalTasks = this.privateKeys.length;
            this.completedTasks = 0;
            
            // Shuffle private keys for random order processing (if enabled)
            let processKeys = [...this.privateKeys];
            const shouldShuffle = process.env.SHUFFLE_WALLETS === 'true';
            
            if (shouldShuffle) {
                for (let i = processKeys.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [processKeys[i], processKeys[j]] = [processKeys[j], processKeys[i]];
                }
                console.log(`🔀 Shuffled wallet order for random processing`);
            } else {
                console.log(`📋 Using original wallet order`);
            }
            
            // Process all wallets in batches
            console.log(`🚀 Starting batch processing of ${this.privateKeys.length} wallets (${this.threadSize} wallets per batch)...`);
            console.log(`⏳ Each wallet will have a random pre-delay of ${process.env.WALLET_DELAY_MIN}-${process.env.WALLET_DELAY_MAX}ms`);
            
            // Use batch processing with processed keys
            const allResults = await this.processWalletsInBatches(processKeys);
            
            // Save results to mapping file
            this.saveResultMapping();
            
            // Display final summary
            const duration = Date.now() - startTime;
            await this.displayFinalSummary(allResults, duration);
            
        } catch (error) {
            console.error('❌ Fatal error in Task Template:', error);
        } finally {
            // Cleanup connections to prevent lingering RPC errors
            console.log('\n🧹 Cleaning up connections...');
            await this.cleanup();
        }
    }
}

module.exports = TaskTemplate; 