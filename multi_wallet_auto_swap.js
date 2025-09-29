const { ethers } = require('ethers');
const { createProvider, getGasPrice } = require('./configs/chain');
const SwapManager = require('./utils/SwapManager');
const { DirectSwapManager } = require('./utils/DirectSwapManager');
const { PriceFetcher } = require('./utils/PriceFetcher');
const https = require('https');

// Load environment variables
require('dotenv').config({ path: '.env_auto_swap' });

class MultiWalletAutoSwap {
    constructor() {
        this.swapManager = null;
        this.suprAddress = process.env.SUPR_ADDRESS || '0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B';
        this.usdcAddress = process.env.USDC_ADDRESS || '0xC316C8252B5F2176d0135Ebb0999E99296998F2e';
        this.provider = null;
        
        // Configuration
        this.checkInterval = parseInt(process.env.CHECK_INTERVAL) || 1000;
        this.minSwapAmount = parseFloat(process.env.MIN_SWAP_AMOUNT) || 250000;
        this.maxSwapAmount = parseFloat(process.env.MAX_SWAP_AMOUNT) || 250000;
        this.swapAmount = parseFloat(process.env.SWAP_AMOUNT) || 250000;
        this.swapRounds = parseInt(process.env.SWAP_ROUNDS) || 10;
        this.autoSwapEnabled = process.env.AUTO_SWAP_ENABLED === 'true';
        this.ultraFastMode = process.env.ULTRA_FAST_MODE === 'true';
        
        // Telegram settings
        this.telegramBotToken = process.env.TELEGRAM_BOT_TOKEN;
        this.telegramChatId = process.env.TELEGRAM_CHAT_ID;
        
        // Foundation wallets
        this.foundationWallets = process.env.FOUNDATION_WALLETS ? 
            process.env.FOUNDATION_WALLETS.split(',').map(w => w.trim()) : [];
        
        // User wallets (load from multiple private key files)
        this.userWallets = [];
        this.walletBalances = {};
        this.previousBalances = {};
        this.privateKeyFiles = [
            process.env.PRIVATE_KEY_FILE || 'privatekey.txt',
            process.env.PRIVATE_KEY_FILE_2 || 'privatekey_wallet2.txt'
        ];
        
        // Monitoring state
        this.isRunning = false;
        this.completedRounds = 0;
        this.totalSwaps = 0;
        this.successfulSwaps = 0;
        this.failedSwaps = 0;
        this.startTime = null;
        this.totalChecks = 0;
        this.foundationActivity = 0;
        this.userReceipts = 0;
        this.botActivations = 0;
        this.foundationStarted = false;
        this.userReceived = false;
        this.botActivated = false;
        
        // Cost tracking
        this.totalGasCostEth = 0;
        this.totalGasCostUsd = 0;
        this.totalGasCostThb = 0;
        this.totalSwapped = 0;
        
        // Gas settings - Maximum Savings
        this.gasBuffer = parseFloat(process.env.SEED_BUFFER) || 0.0000001;
        this.maxGasPrice = parseFloat(process.env.MAX_GAS_PRICE) || 0.0005;
        this.gasMultiplier = parseFloat(process.env.GAS_MULTIPLIER) || 1.0000001;
        this.gasLimitSwap = parseInt(process.env.GAS_LIMIT_SWAP) || 200000;
        this.gasLimitApprove = parseInt(process.env.GAS_LIMIT_APPROVE) || 40000;
        this.gasLimitTransfer = parseInt(process.env.GAS_LIMIT_TRANSFER) || 21000;
        this.minGasPrice = parseFloat(process.env.MIN_GAS_PRICE) || 0.00005;
        this.priorityFee = parseFloat(process.env.PRIORITY_FEE) || 0.00005;
        
            // Slippage Protection Settings - Ultra Ultra Low Risk
            this.slippageTolerance = parseFloat(process.env.SLIPPAGE_TOLERANCE) || 0.05;
            this.minOutputAmount = parseFloat(process.env.MIN_OUTPUT_AMOUNT) || 0;
            this.slippageProtection = process.env.SLIPPAGE_PROTECTION === 'true';
            
            // Price Impact Protection Settings
            this.priceImpactThreshold = parseFloat(process.env.PRICE_IMPACT_THRESHOLD) || 0.2;
            this.maxPriceImpact = parseFloat(process.env.MAX_PRICE_IMPACT) || 0.1;
            this.priceImpactProtection = process.env.PRICE_IMPACT_PROTECTION === 'true';
    }

    async initialize() {
        try {
            console.log('🚀 Initializing Multi Wallet Auto Swap...');
            
            // Initialize swap manager
            this.swapManager = new SwapManager();
            await this.swapManager.initialize();
            
            // Initialize direct swap manager as fallback
            this.directSwapManager = new DirectSwapManager();
            await this.directSwapManager.initialize();
            
            // Initialize price fetcher
            this.priceFetcher = new PriceFetcher();
            await this.priceFetcher.initialize();
            
            // Initialize provider
            this.provider = await createProvider('SEED');
            
            // Load user wallets
            await this.loadUserWallets();
            
            console.log('✅ Multi Wallet Auto Swap initialized successfully!');
            console.log(`📊 Configuration:`);
            console.log(`   Check Interval: ${this.checkInterval}ms`);
            console.log(`   Swap Amount: ${this.swapAmount} SUPR`);
            console.log(`   Swap Rounds: ${this.swapRounds}`);
            console.log(`   User Wallets: ${this.userWallets.length}`);
            console.log(`   Foundation Wallets: ${this.foundationWallets.length}`);
            console.log(`   Auto Swap: ${this.autoSwapEnabled ? 'Enabled' : 'Disabled'}`);
            console.log(`   Ultra Fast Mode: ${this.ultraFastMode ? 'Enabled' : 'Disabled'}`);
            
            return true;
        } catch (error) {
            console.error('❌ Failed to initialize Multi Wallet Auto Swap:', error.message);
            return false;
        }
    }

    async getOptimizedGasPrice(chainId) {
        try {
            // Get gas price from provider with multiple fallbacks
            let gasPrice;
            try {
                const provider = await createProvider(chainId);
                
                // Try getFeeData first (EIP-1559)
                try {
                    const feeData = await provider.getFeeData();
                    if (feeData.gasPrice) {
                        gasPrice = feeData.gasPrice;
                    } else if (feeData.maxFeePerGas) {
                        gasPrice = feeData.maxFeePerGas;
                    } else {
                        throw new Error('No gas price in fee data');
                    }
                } catch (feeError) {
                    console.log('⚠️ getFeeData failed, trying getGasPrice...');
                    try {
                        gasPrice = await provider.getGasPrice();
                    } catch (gasError) {
                        console.log('⚠️ getGasPrice failed, using maximum savings fallback...');
                        gasPrice = ethers.parseUnits('0.00005', 'gwei'); // Maximum savings fallback
                    }
                }
            } catch (providerError) {
                console.log('⚠️ Provider error, using maximum savings fallback gas price');
                gasPrice = ethers.parseUnits('0.00005', 'gwei'); // Maximum savings fallback
            }

            // Use minimal multiplier for maximum efficiency
            const multiplier = this.gasMultiplier;
            const maxGasPrice = this.maxGasPrice;
            
            const multiplierBigInt = BigInt(Math.floor(multiplier * 1000));
            let optimizedGasPrice = (gasPrice * multiplierBigInt) / 1000n;

            // Apply gas price cap
            const maxGasPriceWei = ethers.parseUnits(maxGasPrice.toString(), 'gwei');
            if (optimizedGasPrice > maxGasPriceWei) {
                optimizedGasPrice = maxGasPriceWei;
            }

            return optimizedGasPrice;
        } catch (error) {
            console.error('❌ Error getting optimized gas price:', error.message);
            return ethers.parseUnits('0.00005', 'gwei'); // Maximum savings fallback
        }
    }

    async getOptimizedGasLimit(chainId, operation) {
        try {
            // Gas limits for SEED Network (Maximum Savings)
            const gasLimits = {
                'swap': this.gasLimitSwap,      // 200,000 for swap operations (reduced)
                'approve': this.gasLimitApprove,   // 40,000 for approval operations (reduced)
                'transfer': this.gasLimitTransfer    // 21,000 for standard transfer
            };
            
            return gasLimits[operation] || gasLimits['swap'];
        } catch (error) {
            console.error('❌ Error getting gas limit:', error.message);
            return this.gasLimitSwap; // Default gas limit
        }
    }

    async loadUserWallets() {
        try {
            console.log('🔑 Loading user wallets...');
            
            // Load private keys from multiple files
            const fs = require('fs');
            
            for (const privateKeyFile of this.privateKeyFiles) {
                if (fs.existsSync(privateKeyFile)) {
                    console.log(`📁 Loading from ${privateKeyFile}...`);
                    const privateKeys = fs.readFileSync(privateKeyFile, 'utf8')
                        .split('\n')
                        .map(key => key.trim())
                        .filter(key => key.length > 0);
                    
                    for (const privateKey of privateKeys) {
                        try {
                            const wallet = new ethers.Wallet(privateKey, this.provider);
                            this.userWallets.push({
                                address: wallet.address,
                                privateKey: privateKey,
                                wallet: wallet
                            });
                            console.log(`✅ Loaded wallet: ${wallet.address}`);
                        } catch (error) {
                            console.error(`❌ Failed to load wallet: ${error.message}`);
                        }
                    }
                } else {
                    console.log(`⚠️ Private key file not found: ${privateKeyFile}`);
                }
            }
            
            console.log(`📊 Loaded ${this.userWallets.length} user wallets`);
        } catch (error) {
            console.error('❌ Error loading user wallets:', error.message);
        }
    }

    async sendTelegramNotification(type, data = {}) {
        try {
            if (!this.telegramBotToken || !this.telegramChatId) {
                console.log('⚠️ Telegram not configured');
                return false;
            }

            let message = '';
            const timestamp = new Date().toLocaleString('th-TH');

            switch (type) {
                case 'foundation_activity':
                    message = `🏛️ **Foundation Activity Detected**\n\n` +
                        `💰 Wallet: \`${data.wallet}\`\n` +
                        `📊 SUPR Balance: ${data.balance.toFixed(2)} SUPR\n` +
                        `📈 Change: ${data.change > 0 ? '+' : ''}${data.change.toFixed(2)} SUPR\n` +
                        `⏰ Time: ${timestamp}\n\n` +
                        `🔗 Explorer: https://explorer.superseed.xyz/address/${data.wallet}`;
                    break;

                case 'user_received':
                    message = `🎯 **User Received SUPR**\n\n` +
                        `👤 Wallet: \`${data.wallet}\`\n` +
                        `💰 Amount: ${data.amount.toFixed(2)} SUPR\n` +
                        `📊 Balance: ${data.balance.toFixed(2)} SUPR\n` +
                        `⏰ Time: ${timestamp}\n\n` +
                        `🔗 Explorer: https://explorer.superseed.xyz/address/${data.wallet}`;
                    break;

                case 'bot_activated':
                    message = `🤖 **Auto Swap Bot Activated**\n\n` +
                        `👤 Wallet: \`${data.wallet}\`\n` +
                        `💰 SUPR Balance: ${data.balance.toFixed(2)} SUPR\n` +
                        `🔄 Swap Amount: ${data.swapAmount.toFixed(2)} SUPR\n` +
                        `📊 Rounds: ${data.rounds}\n` +
                        `⏰ Time: ${timestamp}`;
                    break;

                case 'swap_success':
                    message = `✅ **Swap Successful**\n\n` +
                        `👤 Wallet: \`${data.wallet}\`\n` +
                        `💰 SUPR Swapped: ${data.suprAmount.toFixed(2)} SUPR\n` +
                        `💵 USDC Received: ${data.usdcAmount.toFixed(2)} USDC\n` +
                        `📊 Round: ${data.round}/${data.totalRounds}\n` +
                        `⏰ Time: ${timestamp}`;
                    break;

                case 'swap_failed':
                    message = `❌ **Swap Failed**\n\n` +
                        `👤 Wallet: \`${data.wallet}\`\n` +
                        `💰 SUPR Amount: ${data.suprAmount.toFixed(2)} SUPR\n` +
                        `📊 Round: ${data.round}/${data.totalRounds}\n` +
                        `❌ Error: ${data.error}\n` +
                        `⏰ Time: ${timestamp}`;
                    break;

                default:
                    message = `📢 **Auto Swap Alert**\n\n` +
                        `Type: ${type}\n` +
                        `Data: ${JSON.stringify(data)}\n` +
                        `⏰ Time: ${timestamp}`;
            }

            // Send to Telegram using https module
            const postData = JSON.stringify({
                chat_id: this.telegramChatId,
                text: message,
                parse_mode: 'Markdown'
            });

            const options = {
                hostname: 'api.telegram.org',
                port: 443,
                path: `/bot${this.telegramBotToken}/sendMessage`,
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(postData)
                }
            };

            return new Promise((resolve, reject) => {
                const req = https.request(options, (res) => {
                    let data = '';
                    res.on('data', (chunk) => {
                        data += chunk;
                    });
                    res.on('end', () => {
                        if (res.statusCode === 200) {
                            console.log(`✅ Telegram notification sent: ${type}`);
                            resolve(true);
                        } else {
                            console.error(`❌ Failed to send Telegram notification: ${res.statusCode}`);
                            resolve(false);
                        }
                    });
                });

                req.on('error', (error) => {
                    console.error('❌ Error sending Telegram notification:', error.message);
                    resolve(false);
                });

                req.write(postData);
                req.end();
            });
        } catch (error) {
            console.error('❌ Error sending Telegram notification:', error.message);
            return false;
        }
    }

    async checkWalletBalance(wallet) {
        try {
            const suprBalance = await this.swapManager.getTokenBalance(wallet.address, this.suprAddress);
            const usdcBalance = await this.swapManager.getTokenBalance(wallet.address, this.usdcAddress);
            
            const balance = {
                address: wallet.address,
                suprBalance: suprBalance ? parseFloat(suprBalance.formatted) : 0,
                suprFormatted: suprBalance ? suprBalance.formatted : '0',
                usdcBalance: usdcBalance ? parseFloat(usdcBalance.formatted) : 0,
                usdcFormatted: usdcBalance ? usdcBalance.formatted : '0',
                timestamp: new Date().toISOString()
            };
            
            return balance;
        } catch (error) {
            console.error(`❌ Error checking wallet balance ${wallet.address}:`, error.message);
            return {
                address: wallet.address,
                suprBalance: 0,
                suprFormatted: '0',
                usdcBalance: 0,
                usdcFormatted: '0',
                timestamp: new Date().toISOString()
            };
        }
    }

    async checkAllWallets() {
        try {
            console.log('🔍 ULTRA FAST CHECK: Checking all wallets for SUPR balance...');
            
            for (const wallet of this.userWallets) {
                const balance = await this.checkWalletBalance(wallet);
                this.walletBalances[wallet.address] = balance;
                
                // Check for SUPR received
                const previousBalance = this.previousBalances[wallet.address] || 0;
                const currentBalance = balance.suprBalance;
                const change = currentBalance - previousBalance;
                
                if (change > 0) {
                    console.log(`🎯 Wallet ${wallet.address} received ${change.toFixed(2)} SUPR`);
                    
                    // Send notification
                    await this.sendTelegramNotification('user_received', {
                        wallet: wallet.address,
                        amount: change,
                        balance: currentBalance
                    });
                    
                    // Start auto swap if enabled
                    if (this.autoSwapEnabled && currentBalance >= this.minSwapAmount) {
                        await this.startAutoSwap(wallet, currentBalance);
                    }
                }
                
                // Update previous balance
                this.previousBalances[wallet.address] = currentBalance;
            }
            
            console.log('✅ ULTRA FAST monitoring cycle completed. Next check in 1000ms.');
            console.log(`📊 Progress: ${this.completedRounds}/${this.swapRounds} rounds completed`);
        } catch (error) {
            console.error('❌ Error checking all wallets:', error.message);
        }
    }

    async startAutoSwap(wallet, balance) {
        try {
            console.log(`🤖 Starting auto swap for wallet ${wallet.address}`);
            console.log(`💰 SUPR Balance: ${balance.toFixed(2)} SUPR`);
            console.log(`🔄 Swap Amount: ${this.swapAmount.toFixed(2)} SUPR`);
            console.log(`📊 Rounds: ${this.swapRounds}`);
            
            // Send notification
            await this.sendTelegramNotification('bot_activated', {
                wallet: wallet.address,
                balance: balance,
                swapAmount: this.swapAmount,
                rounds: this.swapRounds
            });
            
            // Reset counters
            this.completedRounds = 0;
            this.totalSwaps = 0;
            this.successfulSwaps = 0;
            this.failedSwaps = 0;
            
            // Start swap rounds
            for (let round = 1; round <= this.swapRounds; round++) {
                try {
                    console.log(`🔄 Starting swap round ${round}/${this.swapRounds} for ${wallet.address}`);
                    
                    // Check current balance
                    const currentBalance = await this.checkWalletBalance(wallet);
                    
                    if (currentBalance.suprBalance < this.swapAmount) {
                        console.log(`⚠️ Insufficient SUPR balance. Need ${this.swapAmount}, have ${currentBalance.suprBalance.toFixed(2)}`);
                        break;
                    }
                    
                    // Execute swap
                    const swapResult = await this.executeSwap(wallet, this.swapAmount);
                    
                    if (swapResult.success) {
                        this.successfulSwaps++;
                        console.log(`✅ Swap successful: ${swapResult.suprAmount.toFixed(2)} SUPR → ${swapResult.usdcAmount.toFixed(2)} USDC`);
                        
                        // Send success notification
                        await this.sendTelegramNotification('swap_success', {
                            wallet: wallet.address,
                            suprAmount: swapResult.suprAmount,
                            usdcAmount: swapResult.usdcAmount,
                            round: round,
                            totalRounds: this.swapRounds
                        });
                    } else {
                        this.failedSwaps++;
                        console.log(`❌ Swap failed: ${swapResult.error}`);
                        
                        // Send failure notification
                        await this.sendTelegramNotification('swap_failed', {
                            wallet: wallet.address,
                            suprAmount: this.swapAmount,
                            round: round,
                            totalRounds: this.swapRounds,
                            error: swapResult.error
                        });
                    }
                    
                    this.totalSwaps++;
                    this.completedRounds = round;
                    
                    // Wait between swaps
                    if (round < this.swapRounds) {
                        await new Promise(resolve => setTimeout(resolve, 1000));
                    }
                    
                } catch (error) {
                    console.error(`❌ Error in swap round ${round}:`, error.message);
                    this.failedSwaps++;
                }
            }
            
            console.log(`✅ Auto swap completed for ${wallet.address}`);
            console.log(`📊 Results: ${this.successfulSwaps}/${this.totalSwaps} successful swaps`);
            
        } catch (error) {
            console.error('❌ Error starting auto swap:', error.message);
        }
    }

    async executeSwap(wallet, amount) {
        try {
            console.log(`🔄 Executing swap: ${amount.toFixed(2)} SUPR → USDC`);
            
            // Get optimized gas settings
            const gasPrice = await this.getOptimizedGasPrice('SEED');
            const gasLimit = await this.getOptimizedGasLimit('SEED', 'swap');
            
            console.log(`⛽ Gas Price: ${ethers.formatUnits(gasPrice, 'gwei')} gwei`);
            console.log(`⛽ Gas Limit: ${gasLimit}`);
            
            // Slippage Protection
            let swapOptions = {
                gasPrice: gasPrice,
                gasLimit: gasLimit
            };
            
            if (this.slippageProtection) {
                console.log(`🛡️ Slippage Protection: ${this.slippageTolerance}% tolerance (Ultra Ultra Low Risk)`);
                swapOptions.slippageTolerance = this.slippageTolerance;
                swapOptions.minOutputAmount = this.minOutputAmount;
            }
            
            if (this.priceImpactProtection) {
                console.log(`⚠️ Price Impact Protection: Max ${this.maxPriceImpact}% (Ultra Ultra Low Risk)`);
                swapOptions.maxPriceImpact = this.maxPriceImpact;
                swapOptions.priceImpactThreshold = this.priceImpactThreshold;
            }
            
            // Use the swap manager to execute the swap with optimized gas and slippage protection
            const swapResult = await this.swapManager.swapTokens(
                wallet.wallet,
                this.suprAddress,
                this.usdcAddress,
                ethers.parseUnits(amount.toString(), 18),
                swapOptions
            );
            
            if (swapResult.success) {
                // Track costs
                this.totalSwaps++;
                this.totalSwapped += amount;
                this.totalGasCostEth += parseFloat(swapResult.gasCostEth || 0);
                this.totalGasCostUsd += parseFloat(swapResult.gasCostUsd || 0);
                this.totalGasCostThb += parseFloat(swapResult.gasCostThb || 0);
                
                console.log(`✅ Swap successful! Hash: ${swapResult.txHash}`);
                console.log(`💰 Swapped: ${swapResult.amountIn} SUPR → ${swapResult.amountOut} USDC`);
                console.log(`⛽ Gas Used: ${swapResult.gasUsed} gas`);
                console.log(`💰 Gas Cost: ${swapResult.gasCostEth} ETH`);
                console.log(`💵 Gas Cost: $${swapResult.gasCostUsd} USD`);
                console.log(`🇹🇭 Gas Cost: ฿${swapResult.gasCostThb} THB`);
                
                return {
                    success: true,
                    suprAmount: amount,
                    usdcAmount: parseFloat(swapResult.usdcAmount),
                    txHash: swapResult.txHash,
                    gasUsed: swapResult.gasUsed,
                    gasCostEth: swapResult.gasCostEth,
                    gasCostUsd: swapResult.gasCostUsd,
                    gasCostThb: swapResult.gasCostThb
                };
            } else {
                // Track failed swap costs (0)
                this.totalSwaps++;
                this.totalGasCostEth += 0;
                this.totalGasCostUsd += 0;
                this.totalGasCostThb += 0;
                
                return {
                    success: false,
                    error: swapResult.error
                };
            }
        } catch (error) {
            console.error('❌ Error executing swap:', error.message);
            
            // Track error costs (0)
            this.totalSwaps++;
            this.totalGasCostEth += 0;
            this.totalGasCostUsd += 0;
            this.totalGasCostThb += 0;
            
            return {
                success: false,
                error: error.message
            };
        }
    }

    async startMonitoring() {
        try {
            console.log('🚀 Starting Multi Wallet Auto Swap Monitoring...');
            this.isRunning = true;
            this.startTime = Date.now();
            
            console.log('✅ Multi Wallet Auto Swap Monitoring started!');
            console.log(`📊 Monitoring ${this.userWallets.length} user wallets`);
            console.log(`🏛️ Monitoring ${this.foundationWallets.length} foundation wallets`);
            console.log(`🔄 Auto Swap: ${this.autoSwapEnabled ? 'Enabled' : 'Disabled'}`);
            console.log(`⚡ Ultra Fast Mode: ${this.ultraFastMode ? 'Enabled' : 'Disabled'}`);
            
            // Start monitoring loop
            while (this.isRunning) {
                try {
                    // Check all wallets
                    await this.checkAllWallets();
                    
                    // Wait before next check
                    await new Promise(resolve => setTimeout(resolve, this.checkInterval));
                    
                } catch (error) {
                    console.error('❌ Error in monitoring loop:', error.message);
                    await new Promise(resolve => setTimeout(resolve, 10000)); // Wait 10 seconds on error
                }
            }
        } catch (error) {
            console.error('❌ Error starting monitoring:', error.message);
        }
    }

    stopMonitoring() {
        console.log('🛑 Stopping Multi Wallet Auto Swap Monitoring...');
        this.isRunning = false;
        
        // Show final statistics
        this.showFinalStatistics();
    }

    showFinalStatistics() {
        console.log('\n📊 Multi Wallet Auto Swap Final Statistics:');
        console.log('═══════════════════════════════════════');
        console.log(`⏱️ Duration: ${this.getDuration()}`);
        console.log(`🔍 Total Checks: ${this.totalChecks || 0}`);
        console.log(`🏛️ Foundation Activity: ${this.foundationActivity || 0}`);
        console.log(`💰 User Receipts: ${this.userReceipts || 0}`);
        console.log(`🤖 Bot Activations: ${this.botActivations || 0}`);
        console.log(`🔄 Total Swaps: ${this.totalSwaps}`);
        console.log(`✅ Successful Swaps: ${this.successfulSwaps}`);
        console.log(`❌ Failed Swaps: ${this.failedSwaps}`);
        console.log(`💰 Total Swapped: ${this.totalSwapped.toFixed(2)} SUPR`);
        console.log(`🏛️ Monitored Foundation Wallets: ${this.foundationWallets.length}`);
        console.log(`👛 Monitored User Wallets: ${this.userWallets.length}`);
        console.log(`🎯 Rounds Completed: ${this.completedRounds}/${this.swapRounds}`);
        
        console.log('\n💰 Cost Analysis:');
        console.log(`🔄 Total Swaps: ${this.totalSwaps}`);
        console.log(`⛽ Total Gas Cost: ${this.totalGasCostEth.toFixed(8)} ETH`);
        console.log(`💵 Total Gas Cost: $${this.totalGasCostUsd.toFixed(4)} USD`);
        console.log(`🇹🇭 Total Gas Cost: ฿${this.totalGasCostThb.toFixed(2)} THB`);
        
        if (this.totalSwaps > 0) {
            const avgCostEth = this.totalGasCostEth / this.totalSwaps;
            const avgCostUsd = this.totalGasCostUsd / this.totalSwaps;
            const avgCostThb = this.totalGasCostThb / this.totalSwaps;
            
            console.log(`\n📊 Average Cost per Swap:`);
            console.log(`⛽ Average Gas Cost: ${avgCostEth.toFixed(8)} ETH`);
            console.log(`💵 Average Gas Cost: $${avgCostUsd.toFixed(4)} USD`);
            console.log(`🇹🇭 Average Gas Cost: ฿${avgCostThb.toFixed(2)} THB`);
        }
        
        console.log('\n📱 Notification Status:');
        console.log(`🏛️ Foundation Started: ${this.foundationStarted ? '✅' : '❌'}`);
        console.log(`💰 User Received: ${this.userReceived ? '✅' : '❌'}`);
        console.log(`🤖 Bot Activated: ${this.botActivated ? '✅' : '❌'}`);
    }

    getDuration() {
        if (!this.startTime) return 'Unknown';
        const duration = Date.now() - this.startTime;
        const minutes = Math.floor(duration / 60000);
        const seconds = Math.floor((duration % 60000) / 1000);
        return `${minutes} minutes ${seconds} seconds`;
    }

    showStatus() {
        console.log('\n📊 Multi Wallet Auto Swap Status:');
        console.log('═══════════════════════════════════════');
        console.log(`🔄 Monitoring: ${this.isRunning ? 'Running' : 'Stopped'}`);
        console.log(`👤 User Wallets: ${this.userWallets.length}`);
        console.log(`🏛️ Foundation Wallets: ${this.foundationWallets.length}`);
        console.log(`💰 Swap Amount: ${this.swapAmount} SUPR`);
        console.log(`📊 Swap Rounds: ${this.swapRounds}`);
        console.log(`✅ Successful Swaps: ${this.successfulSwaps}`);
        console.log(`❌ Failed Swaps: ${this.failedSwaps}`);
        console.log(`📈 Total Swaps: ${this.totalSwaps}`);
        console.log(`🔄 Completed Rounds: ${this.completedRounds}`);
        
        console.log('\n💡 Features:');
        console.log('   ✅ Multi-wallet monitoring');
        console.log('   ✅ Auto swap on SUPR receipt');
        console.log('   ✅ Foundation wallet tracking');
        console.log('   ✅ Telegram notifications');
        console.log('   ✅ Ultra fast mode');
        console.log('   ✅ Real-time balance tracking');
    }
}

// Main execution
async function main() {
    const monitor = new MultiWalletAutoSwap();
    
    // Initialize monitor
    const initialized = await monitor.initialize();
    if (!initialized) {
        console.log('❌ Failed to initialize monitor');
        return;
    }
    
    // Show status
    monitor.showStatus();
    
    // Start monitoring
    await monitor.startMonitoring();
}

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Received SIGINT, shutting down gracefully...');
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\n🛑 Received SIGTERM, shutting down gracefully...');
    process.exit(0);
});

// Run if called directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = MultiWalletAutoSwap;
