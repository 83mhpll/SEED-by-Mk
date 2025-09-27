require('dotenv').config();
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const SuperseedBridgeManager = require('./interact/SuperseedBridgeManager.js');
const SwapManager = require('./utils/SwapManager.js');
const ProxyManager = require('./utils/ProxyManager.js');
const LoginManager = require('./utils/LoginManager.js');
const { ethers } = require('ethers'); // Added ethers import

// Bot configuration
const CONFIG = {
    // Wallet processing settings
    batchSize: 5, // Process wallets in batches of 5
    batchDelay: {
        min: 30000, // 30 seconds between batches
        max: 60000  // 60 seconds between batches
    },
    
    // Main loop settings
    loopDelay: {
        min: 1 * 60 * 1000,  // 5 minutes between main loops
        max: 1 * 60 * 1000  // 15 minutes between main loops
    },
    
    // Error handling
    maxRetries: 3,
    retryDelay: 10000, // 10 seconds between retries
    
    // Logging
    enableDetailedLogging: true
};

class SuperseedBridgeBot {
    constructor() {
        this.manager = null;
        this.swapManager = null;
        this.loginManager = null;
        this.privateKeys = [];
        this.running = false;
        this.currentLoop = 0;
        this.stats = {
            totalProcessed: 0,
            successfulBridges: 0,
            failedBridges: 0,
            walletsInCooldown: 0,
            startTime: Date.now()
        };
    }

    // Show main menu after mode selection
    async showMainMenu() {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        return new Promise((resolve) => {
            console.log('\n🏠 === MAIN MENU ===');
            console.log('1. Login wallets to Superseed');
            console.log('2. Start bridge bot');
            console.log('3. 🔄 USDC/SUPR Swap Menu');
            rl.question('\nEnter your choice (1-3): ', (answer) => {
                rl.close();
                const choice = parseInt(answer);
                if (choice === 1) {
                    resolve('login');
                } else if (choice === 2) {
                    resolve('bridge');
                } else if (choice === 3) {
                    resolve('swap');
                } else {
                    console.log('❌ Invalid choice. Exiting...');
                    process.exit(1);
                }
            });
        });
    }

    // Select mode (test or production)
    async selectMode() {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        console.log('\n🔧 === SELECT MODE ===');
        console.log('1. 🧪 Test Mode (privatekey_test.txt)');
        console.log('2. 🚀 Production Mode (privatekey.txt)');
        console.log('=====================\n');

        const choice = await new Promise((resolve) => {
            rl.question('Select mode (1-2): ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });

        if (choice === '1') {
            this.keyFileName = 'privatekey_test.txt';
            console.log('✅ Test mode selected');
            return true;
        } else if (choice === '2') {
            this.keyFileName = 'privatekey.txt';
            console.log('✅ Production mode selected');
            return true;
        } else {
            console.log('❌ Invalid choice. Exiting...');
            return false;
        }
    }

    // Load private keys from file
    loadPrivateKeys() {
        try {
            const keyFile = path.join(__dirname, this.keyFileName || 'privatekey.txt');
            if (!fs.existsSync(keyFile)) {
                throw new Error(`${this.keyFileName || 'privatekey.txt'} file not found`);
            }
            
            const content = fs.readFileSync(keyFile, 'utf8');
            this.privateKeys = content
                .split('\n')
                .map(key => key.trim())
                .filter(key => key.length > 0)
                .filter(key => key.startsWith('0x'));
            
            if (this.privateKeys.length === 0) {
                throw new Error(`No valid private keys found in ${this.keyFileName || 'privatekey.txt'}`);
            }
            
            console.log(`📂 Loaded ${this.privateKeys.length} private keys from ${this.keyFileName || 'privatekey.txt'}`);
            return true;
        } catch (error) {
            console.log('❌ Error loading private keys:', error.message);
            return false;
        }
    }

    // Initialize bot components
    async initialize() {
        try {
            console.log('🚀 Initializing Superseed Bridge Bot...');
            
            // Load private keys
            if (!this.loadPrivateKeys()) {
                return false;
            }
            
            // Initialize manager
            this.manager = new SuperseedBridgeManager();
            
            // Set starting configuration if available
            if (this.startingWallet !== undefined && this.startingChain) {
                this.manager.setStartingConfiguration(this.startingWallet, this.startingChain);
                console.log(`🎯 Set starting configuration: Wallet ${this.startingWallet + 1}, Chain ${this.startingChain}`);
            }
            
            // Initialize proxy manager if proxy is enabled
            if (process.env.PROXY_USE === 'true') {
                this.manager.proxyManager = new ProxyManager();
                await this.manager.proxyManager.initialize();
                console.log('🔄 Proxy manager initialized');
            } else {
                this.manager.proxyManager = null;
                console.log('🔗 Direct connection mode (no proxy)');
            }
            
            console.log('✅ Bot initialized successfully');
            return true;
        } catch (error) {
            console.log('❌ Error initializing bot:', error.message);
            return false;
        }
    }

    // Create wallet order (can be shuffled or sequential)
    createWalletOrder(totalWallets) {
        // Create array of wallet indices [0, 1, 2, 3, 4]
        let indices = Array.from({length: totalWallets}, (_, i) => i);
        
        // Apply starting wallet offset if configured
        if (this.startingWallet !== undefined) {
            // Rotate array to start from selected wallet
            const startIndex = this.startingWallet;
            indices = [...indices.slice(startIndex), ...indices.slice(0, startIndex)];
            console.log(`🎯 Starting from wallet ${this.startingWallet + 1}`);
        }
        
        // Shuffle the order (except for starting wallet)
        if (indices.length > 1) {
            const firstWallet = indices[0]; // Keep starting wallet first
            const remainingWallets = indices.slice(1);
            
            // Fisher-Yates shuffle for remaining wallets
            for (let i = remainingWallets.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [remainingWallets[i], remainingWallets[j]] = [remainingWallets[j], remainingWallets[i]];
            }
            
            indices = [firstWallet, ...remainingWallets];
        }
        
        return indices;
    }

    // Process custom wallet batch with specific indices - Sequential wallet processing
    async processCustomWalletBatch(walletIndices) {
        const results = [];
        
        console.log(`\n📦 Processing Sequential Wallet Pattern: [${walletIndices.map(i => i + 1).join(' → ')}]`);
        console.log(`🔄 Each wallet will complete full cycle: BASE → SEED → BASE (to next wallet)`);
        
        for (let i = 0; i < walletIndices.length; i++) {
            const currentWalletIndex = walletIndices[i];
            const nextWalletIndex = walletIndices[(i + 1) % walletIndices.length]; // Circular pattern
            
            try {
                if (!this.running) {
                    console.log('🛑 Bot stopped during wallet processing');
                    break;
                }
                
                console.log(`\n🔍 Processing Wallet ${currentWalletIndex + 1} (${i + 1}/${walletIndices.length})`);
                console.log(`📍 Target for SEED→BASE: Wallet ${nextWalletIndex + 1}`);
                
                // Process complete wallet cycle: BASE → SEED → BASE (to next wallet)
                const result = await this.processWalletFullCycle(
                    currentWalletIndex, 
                    nextWalletIndex, 
                    this.privateKeys[currentWalletIndex],
                    this.privateKeys[nextWalletIndex]
                );
                
                this.stats.totalProcessed++;
                
                if (result.success) {
                    this.stats.successfulBridges++;
                    console.log(`✅ Wallet ${currentWalletIndex + 1} completed full cycle: ${result.message}`);
                } else {
                    this.stats.failedBridges++;
                    if (result.message.includes('cooldown')) {
                        this.stats.walletsInCooldown++;
                    }
                    console.log(`❌ Wallet ${currentWalletIndex + 1} failed: ${result.message}`);
                }
                
                results.push(result);
                
                // Add delay between wallet cycles
                if (i < walletIndices.length - 1) {
                    const cycleDelay = this.getRandomDelay(15000, 30000); // 15-30 seconds between wallet cycles
                    console.log(`⏳ Waiting ${Math.round(cycleDelay / 1000)}s before next wallet cycle...`);
                    await new Promise(resolve => setTimeout(resolve, cycleDelay));
                }
                
            } catch (error) {
                console.log(`❌ Critical error processing wallet ${currentWalletIndex + 1}:`, error.message);
                this.stats.failedBridges++;
                results.push({
                    success: false,
                    message: error.message,
                    data: null
                });
            }
        }
        
        return results;
    }

    // Process complete wallet cycle: BASE → SEED → BASE (to next wallet)
    async processWalletFullCycle(currentWalletIndex, nextWalletIndex, currentPrivateKey, nextPrivateKey) {
        try {
            const currentWallet = new ethers.Wallet(currentPrivateKey);
            const nextWallet = new ethers.Wallet(nextPrivateKey);
            
            console.log(`\n🔄 Starting Full Cycle for Wallet ${currentWalletIndex + 1}`);
            console.log(`📤 From: ${currentWallet.address}`);
            console.log(`📥 To: ${nextWallet.address}`);
            
            // Step 1: BASE → SEED (same wallet)
            console.log(`\n🌉 Step 1/3: BASE → SEED (Wallet ${currentWalletIndex + 1})`);
            const step1Result = await this.manager.processSingleBridge(
                currentWalletIndex, 
                currentPrivateKey, 
                'BASE', 
                'SEED',
                currentWallet.address // Bridge to same wallet
            );
            
            if (!step1Result.success) {
                return {
                    success: false,
                    message: `Step 1 failed: ${step1Result.message}`,
                    data: step1Result
                };
            }
            
            console.log(`✅ Step 1 completed: ${step1Result.message}`);
            
            // Wait for cooldown after BASE → SEED
            const cooldownDelay = this.getRandomDelay(
                this.manager.config.cooldowns.onSeed.min,
                this.manager.config.cooldowns.onSeed.max
            );
            console.log(`⏳ SEED cooldown: ${Math.round(cooldownDelay / 60000)} minutes...`);
            await new Promise(resolve => setTimeout(resolve, cooldownDelay));
            
            // Get baseline balance at next wallet before Step 2
            console.log(`📊 Getting baseline balance at Wallet ${nextWalletIndex + 1} before Step 2...`);
            const provider = await this.manager.getProvider('BASE');
            const nextWalletBaseline = parseFloat(ethers.formatEther(await provider.getBalance(nextWallet.address)));
            console.log(`💰 Wallet ${nextWalletIndex + 1} baseline BASE balance: ${nextWalletBaseline.toFixed(6)} ETH`);
            
            // Step 2: SEED → BASE (to next wallet)
            console.log(`\n🌉 Step 2/3: SEED → BASE (Wallet ${currentWalletIndex + 1} → Wallet ${nextWalletIndex + 1})`);
            const step2Result = await this.manager.processSingleBridge(
                currentWalletIndex, 
                currentPrivateKey, 
                'SEED', 
                'BASE',
                nextWallet.address // Bridge to next wallet
            );
            
            if (!step2Result.success) {
                return {
                    success: false,
                    message: `Step 2 failed: ${step2Result.message}`,
                    data: step2Result
                };
            }
            
            console.log(`✅ Step 2 completed: ${step2Result.message}`);
            
            // Step 3: Wait for balance confirmation at target wallet
            console.log(`\n🔍 Step 3/3: Waiting for balance confirmation at Wallet ${nextWalletIndex + 1}...`);
            
            // Calculate expected amount from Step 2 result
            const expectedAmount = step2Result.data?.amount || '0.001'; // fallback amount
            
            const balanceConfirmed = await this.waitForBalanceIncrease(
                nextWallet.address, 
                'BASE', 
                expectedAmount, 
                null, 
                10 * 60 * 1000, 
                30 * 1000, 
                nextWalletBaseline
            );
            
            if (!balanceConfirmed) {
                return {
                    success: false,
                    message: `Balance confirmation failed at Wallet ${nextWalletIndex + 1}`,
                    data: null
                };
            }
            
            console.log(`✅ Step 3 completed: Balance confirmed at Wallet ${nextWalletIndex + 1}`);
            
            // Final cooldown before next wallet cycle
            const finalCooldown = this.getRandomDelay(
                this.manager.config.cooldowns.onBase.min,
                this.manager.config.cooldowns.onBase.max
            );
            console.log(`⏳ Final cooldown: ${Math.round(finalCooldown / 1000)} seconds...`);
            await new Promise(resolve => setTimeout(resolve, finalCooldown));
            
            return {
                success: true,
                message: `Full cycle completed: BASE→SEED→BASE(Wallet ${nextWalletIndex + 1})`,
                data: {
                    step1: step1Result,
                    step2: step2Result,
                    targetWallet: nextWallet.address
                }
            };
            
        } catch (error) {
            return {
                success: false,
                message: `Wallet cycle error: ${error.message}`,
                data: null
            };
        }
    }

    // Wait for balance increase at target wallet
    async waitForBalanceIncrease(targetAddress, chain, expectedAmount, minExpected, maxWaitTime = 10 * 60 * 1000, checkInterval = 30 * 1000, baseline = null) {
        const startTime = Date.now();
        
        console.log(`🔍 Monitoring ${chain} balance for ${targetAddress}`);
        
        // Get initial balance
        const provider = await this.manager.getProvider(chain);
        let initialBalance;
        if (baseline !== null) {
            initialBalance = ethers.parseEther(baseline.toString());
            console.log(`💰 Using provided baseline: ${baseline.toFixed(6)} ETH`);
        } else {
            try {
                initialBalance = await provider.getBalance(targetAddress);
                console.log(`📊 Initial ${chain} balance: ${ethers.formatEther(initialBalance)} ETH`);
            } catch (error) {
                console.log(`❌ Failed to get initial balance: ${error.message}`);
                return false;
            }
        }
        
        while (Date.now() - startTime < maxWaitTime) {
            try {
                const currentBalance = await provider.getBalance(targetAddress);
                
                // Check if balance increased
                if (currentBalance > initialBalance) {
                    const increase = ethers.formatEther(currentBalance - initialBalance);
                    console.log(`✅ Balance increased by ${increase} ${chain}!`);
                    console.log(`📊 New ${chain} balance: ${ethers.formatEther(currentBalance)} ETH`);
                    
                    // If baseline is provided, calculate expected increase
                    if (baseline !== null) {
                        const expectedIncrease = parseFloat(increase);
                        if (minExpected !== null && expectedIncrease < minExpected) {
                            console.log(`⚠️ Expected increase (${expectedIncrease} ETH) is less than minimum expected (${minExpected} ETH).`);
                            return false; // Balance increase is less than expected
                        }
                        if (expectedAmount !== null && expectedIncrease < parseFloat(expectedAmount)) {
                            console.log(`⚠️ Expected increase (${expectedIncrease} ETH) is less than expected amount (${expectedAmount} ETH).`);
                            return false; // Balance increase is less than expected
                        }
                    }
                    return true;
                }
                
                const elapsed = Math.round((Date.now() - startTime) / 1000);
                console.log(`⏳ Still waiting... (${elapsed}s elapsed)`);
                
                // Wait before next check
                await new Promise(resolve => setTimeout(resolve, checkInterval));
                
            } catch (error) {
                console.log(`❌ Error checking balance: ${error.message}`);
                await new Promise(resolve => setTimeout(resolve, checkInterval));
            }
        }
        
        console.log(`⏰ Timeout waiting for balance increase (${maxWaitTime / 60000} minutes)`);
        return false;
    }

    // Get random delay within range
    getRandomDelay(min, max) {
        return Math.random() * (max - min) + min;
    }

    // Display current statistics
    displayStats() {
        const runTime = Date.now() - this.stats.startTime;
        const runTimeMinutes = Math.round(runTime / 60000);
        const successRate = this.stats.totalProcessed > 0 
            ? Math.round((this.stats.successfulBridges / this.stats.totalProcessed) * 100) 
            : 0;
        
        console.log('\n📊 === BOT STATISTICS ===');
        console.log(`⏱️  Runtime: ${runTimeMinutes} minutes`);
        console.log(`🔄 Loop: ${this.currentLoop}`);
        console.log(`📝 Total Processed: ${this.stats.totalProcessed}`);
        console.log(`✅ Successful Bridges: ${this.stats.successfulBridges}`);
        console.log(`❌ Failed Bridges: ${this.stats.failedBridges}`);
        console.log(`⏱️  Wallets in Cooldown: ${this.stats.walletsInCooldown}`);
        console.log(`📈 Success Rate: ${successRate}%`);
        
        // Display storage statistics if available
        if (this.manager && this.manager.walletStorage) {
            const storageStats = this.manager.walletStorage.getStorageStats();
            console.log(`💾 Wallet Storage: ${storageStats.totalWallets} wallets, ${storageStats.totalSizeKB} KB`);
            console.log(`🔗 Connection Mode: ${process.env.PROXY_USE === 'true' ? 'Proxy' : 'Direct'}`);
        }
        
        console.log('========================\n');
    }

    // Process wallets in batches
    async processWalletBatch(startIndex, batchSize) {
        const batch = this.privateKeys.slice(startIndex, startIndex + batchSize);
        const results = [];
        
        console.log(`\n🎯 Processing batch ${Math.floor(startIndex / batchSize) + 1}: wallets ${startIndex + 1}-${startIndex + batch.length}`);
        
        for (let i = 0; i < batch.length; i++) {
            const walletIndex = startIndex + i;
            const privateKey = batch[i];
            
            try {
                console.log(`\n--- Processing wallet ${walletIndex + 1}/${this.privateKeys.length} ---`);
                
                const result = await this.manager.processWallet(walletIndex, privateKey);
                results.push(result);
                
                // Update statistics
                this.stats.totalProcessed++;
                if (result.success) {
                    this.stats.successfulBridges++;
                    console.log(`✅ Wallet ${walletIndex + 1} processed successfully`);
                } else {
                    this.stats.failedBridges++;
                    if (result.message === 'Wallet in cooldown period') {
                        this.stats.walletsInCooldown++;
                    }
                    console.log(`❌ Wallet ${walletIndex + 1} failed: ${result.message}`);
                }
                
                // Add delay between wallets in same batch
                if (i < batch.length - 1) {
                    const walletDelay = this.getRandomDelay(5000, 15000); // 5-15 seconds
                    console.log(`⏳ Waiting ${Math.round(walletDelay / 1000)}s before next wallet...`);
                    await new Promise(resolve => setTimeout(resolve, walletDelay));
                }
                
            } catch (error) {
                console.log(`❌ Critical error processing wallet ${walletIndex + 1}:`, error.message);
                this.stats.failedBridges++;
                results.push({
                    success: false,
                    message: error.message,
                    data: null
                });
            }
        }
        
        return results;
    }

    // Main processing loop
    async runMainLoop() {
        try {
            this.currentLoop++;
            console.log(`\n🔄 === STARTING LOOP ${this.currentLoop} ===`);
            
            // Reset cooldown counter
            this.stats.walletsInCooldown = 0;
            
            // Create wallet order (can be shuffled or sequential)
            const totalWallets = this.privateKeys.length;
            const walletIndices = this.createWalletOrder(totalWallets);
            const batchSize = CONFIG.batchSize;
            
            console.log(`🎲 Wallet processing order: [${walletIndices.map(i => i + 1).join(', ')}]`);
            
            for (let i = 0; i < totalWallets; i += batchSize) {
                if (!this.running) {
                    console.log('🛑 Bot stopped, breaking loop');
                    break;
                }
                
                // Get batch of wallet indices
                const batchIndices = walletIndices.slice(i, i + batchSize);
                
                // Process batch with custom indices
                await this.processCustomWalletBatch(batchIndices);
                
                // Add delay between batches (except for last batch)
                if (i + batchSize < totalWallets) {
                    const batchDelay = this.getRandomDelay(CONFIG.batchDelay.min, CONFIG.batchDelay.max);
                    console.log(`\n⏳ Batch delay: ${Math.round(batchDelay / 1000)}s before next batch...`);
                    await new Promise(resolve => setTimeout(resolve, batchDelay));
                }
            }
            
            // Display statistics after each loop
            this.displayStats();
            
            console.log(`✅ Loop ${this.currentLoop} completed`);
            
        } catch (error) {
            console.log(`❌ Error in main loop ${this.currentLoop}:`, error.message);
        }
    }

    // Start the bot
    async start() {
        if (this.running) {
            console.log('⚠️  Bot is already running');
            return;
        }
        
        console.log('🎯 Starting Superseed Bridge Bot...');
        
        // Initialize if not already done
        if (!this.manager) {
            if (!await this.initialize()) {
                console.log('❌ Failed to initialize bot');
                return;
            }
        }
        
        this.running = true;
        this.stats.startTime = Date.now();
        
        console.log('🚀 Bot started successfully!');
        console.log(`📊 Configuration:`);
        console.log(`   - Wallets: ${this.privateKeys.length}`);
        console.log(`   - Batch Size: ${CONFIG.batchSize}`);
        console.log(`   - Bridge Mode: ${process.env.BRIDGE_MODE || 'random_amount'}`);
        console.log(`   - Use Proxy: ${process.env.PROXY_USE === 'true' ? 'Yes' : 'No'}`);
        
        // Show starting configuration if set
        if (this.startingWallet !== undefined && this.startingChain) {
            const startWallet = new (require('ethers')).Wallet(this.privateKeys[this.startingWallet]);
            console.log(`   - Starting Wallet: ${this.startingWallet + 1} (${startWallet.address})`);
            console.log(`   - Starting Chain: ${this.startingChain}`);
        } else {
            console.log(`   - Starting Wallet: 1 (Default)`);
            console.log(`   - Starting Chain: User selected (Default)`);
        }
         
         const bridgeMode = process.env.BRIDGE_MODE || 'random_amount';
         if (bridgeMode === 'fix_amount' || bridgeMode === 'random_amount') {
             console.log(`   - Bridge Amount: ${process.env.MIN_BRIDGE_ETH || '0.001'}-${process.env.MAX_BRIDGE_ETH || '0.1'} ETH`);
         } else if (bridgeMode === 'random_percentage') {
             console.log(`   - Bridge Percentage: ${process.env.MIN_BRIDGE_PERCENTAGE || '90'}-${process.env.MAX_BRIDGE_PERCENTAGE || '95'}% of balance`);
         }
         
         console.log(`   - Random Decimal: ${process.env.DECIMAL_PRECISION || '4'} places`);
         console.log(`   - SEED Cooldown: ${(parseInt(process.env.COOLDOWN_SEED_MIN_MS) || 1800000) / 60000}-${(parseInt(process.env.COOLDOWN_SEED_MAX_MS) || 3600000) / 60000} min`);
         console.log(`   - BASE Cooldown: ${(parseInt(process.env.COOLDOWN_BASE_MIN_MS) || 10000) / 1000}-${(parseInt(process.env.COOLDOWN_BASE_MAX_MS) || 60000) / 1000} sec`);
        
        // Get max loops from env
        const maxLoops = parseInt(process.env.LOOP) || 999999; // Default to unlimited if not set
        console.log(`   - Max Loops: ${maxLoops === 999999 ? 'Unlimited' : maxLoops}`);
        
        // Main loop
        while (this.running && this.currentLoop < maxLoops) {
            try {
                await this.runMainLoop();
                
                // Check if we've reached the loop limit
                if (this.currentLoop >= maxLoops) {
                    console.log(`\n🏁 Reached maximum loops (${maxLoops}). Stopping bot...`);
                    this.running = false;
                    break;
                }
                
                if (this.running) {
                    // Wait before next loop
                    const loopDelay = this.getRandomDelay(CONFIG.loopDelay.min, CONFIG.loopDelay.max);
                    console.log(`\n⏳ Next loop in ${Math.round(loopDelay / 60000)} minutes...`);
                    
                    // Countdown display
                    const countdownInterval = 30000; // Update every 30 seconds
                    let remainingTime = loopDelay;
                    
                    while (remainingTime > 0 && this.running) {
                        const minutes = Math.round(remainingTime / 60000);
                        if (minutes > 0) {
                            console.log(`⏳ Next loop in ${minutes} minutes...`);
                        }
                        
                        const waitTime = Math.min(countdownInterval, remainingTime);
                        await new Promise(resolve => setTimeout(resolve, waitTime));
                        remainingTime -= waitTime;
                    }
                }
                
            } catch (error) {
                console.log('❌ Critical error in main loop:', error.message);
                console.log('⏳ Waiting 5 minutes before retry...');
                await new Promise(resolve => setTimeout(resolve, 5 * 60 * 1000));
            }
        }
        
        console.log('🛑 Bot stopped');
    }

    // Stop the bot
    stop() {
        console.log('🛑 Stopping bot...');
        this.running = false;
    }

    // Login process for all wallets
    async loginProcess() {
        try {
            console.log('\n🔐 === WALLET LOGIN PROCESS ===');
            
            // Initialize login manager
            this.loginManager = new LoginManager();
            this.loginManager.displayAuthStatus();
            
            // Load private keys
            const loaded = this.loadPrivateKeys();
            if (!loaded || this.privateKeys.length === 0) {
                console.log('❌ No private keys found in privatekey.txt');
                return;
            }
            
            console.log(`📊 Found ${this.privateKeys.length} wallets to process`);
            
            // Initialize managers
            this.manager = new SuperseedBridgeManager();
            
            // Initialize proxy if enabled
            if (process.env.PROXY_USE === 'true') {
                const proxyManager = new ProxyManager();
                await proxyManager.initialize();
                this.manager.proxyManager = proxyManager;
                console.log('🔄 Proxy manager initialized');
            }
            
            let successCount = 0;
            let failedCount = 0;
            
            // Process each wallet for login
            for (let i = 0; i < this.privateKeys.length; i++) {
                const privateKey = this.privateKeys[i];
                const wallet = new ethers.Wallet(privateKey);
                const walletAddress = wallet.address;
                
                console.log(`\n💼 Processing wallet ${i + 1}/${this.privateKeys.length}: ${walletAddress.slice(0, 8)}...`);
                
                try {
                    // Get user agent for this wallet first
                    const userAgent = this.manager.userAgentManager.getUserAgentForWallet(walletAddress);
                    
                    // Get proxy for this wallet
                    let proxy = null;
                    if (this.manager.proxyManager) {
                        proxy = this.manager.proxyManager.getProxyForWallet(walletAddress);
                        if (proxy) {
                            console.log(`🔄 Using proxy: ${proxy.host}:${proxy.port}`);
                            console.log(`🔍 Proxy details:`, {
                                protocol: proxy.protocol,
                                auth: proxy.auth ? 'Present' : 'None',
                                raw: proxy.raw ? 'Present' : 'None'
                            });
                            
                            // Test: Try without proxy first for debugging
                            console.log(`🧪 Testing without proxy first...`);
                            const testAuth = await this.loginManager.loginWallet(walletAddress, privateKey, null, userAgent);
                            if (testAuth) {
                                console.log(`✅ Success without proxy! Proxy might be blocked.`);
                                successCount++;
                                continue;
                            } else {
                                console.log(`❌ Failed without proxy, trying with proxy...`);
                            }
                        } else {
                            console.log(`⚠️ No proxy assigned for wallet`);
                        }
                    }
                    
                    // Attempt login
                    const authResult = await this.loginManager.loginWallet(walletAddress, privateKey, proxy, userAgent);
                    
                    if (authResult) {
                        successCount++;
                        console.log(`✅ Wallet ${i + 1} login successful`);
                    } else {
                        failedCount++;
                        console.log(`❌ Wallet ${i + 1} login failed`);
                    }
                    
                    // Add delay between wallets
                    if (i < this.privateKeys.length - 1) {
                        const delay = 2000 + Math.random() * 3000; // 2-5 seconds
                        console.log(`⏳ Waiting ${Math.round(delay/1000)}s before next wallet...`);
                        await new Promise(resolve => setTimeout(resolve, delay));
                    }
                    
                } catch (error) {
                    failedCount++;
                    console.log(`❌ Error processing wallet ${i + 1}:`, error.message);
                }
            }
            
            // Display final results
            console.log(`\n🏁 === LOGIN PROCESS COMPLETED ===`);
            console.log(`✅ Successful logins: ${successCount}`);
            console.log(`❌ Failed logins: ${failedCount}`);
            console.log(`📊 Total wallets: ${this.privateKeys.length}`);
            
            // Display updated auth status
            this.loginManager.displayAuthStatus();
            
        } catch (error) {
            console.log('❌ Error in login process:', error.message);
        }
    }

    // Display help
    showHelp() {
        console.log('\n🤖 === SUPERSEED BRIDGE BOT ===');
        console.log('Automated bridge bot for ETH <-> BASE <-> SEED');
        console.log('\nSupported routes:');
        console.log('  • ETH -> SEED (via OptimismDeposit)');
        console.log('  • BASE -> SEED (via Relay Contract)');
        console.log('  • SEED -> BASE (via Relay Contract)');
        
        console.log('\nContract Addresses:');
        console.log('  • ETH: 0x8b0576E39F1233679109F9b40cFcC2a7E0901Ede');
        console.log('  • BASE: 0xa5F565650890fBA1824Ee0F21EbBbF660a179934');
        console.log('  • SEED: 0x7F4babd2C7D35221e72Ab67Ea72Cba99573A0089');
        console.log('\nFeatures:');
        console.log('  • Smart cooldown management');
        console.log('  • Automatic gas price optimization');
        console.log('  • Transaction simulation before sending');
        console.log('  • Proxy rotation for RPC calls');
        console.log('  • Human-like behavior patterns');
        console.log('  • Multiple bridge modes (fix/random/percentage)');
        console.log('  • Configurable decimal precision');
        console.log('\nFiles required:');
        console.log('  • privatekey.txt - Private keys (one per line)');
        console.log('  • proxy.txt - Proxy list (optional, use with PROXY_USE=true)');
        console.log('  • .env - Configuration file');
        
        console.log('\nBridge Strategy:');
        console.log('  • First Wallet: Selects preferred chain (ETH/BASE/SEED)');
        console.log('  • Other Wallets: Follow BASE → SEED → BASE pattern');
        console.log('  • IP Tracking: Monitor IP addresses for each wallet');
        
        console.log('\nBridge Modes (.env BRIDGE_MODE):');
        console.log('  • fix_amount - Use MIN_BRIDGE_ETH as fixed amount');
        console.log('  • random_amount - Random between MIN/MAX_BRIDGE_ETH');
        console.log('  • random_percentage - Random % of balance (MIN/MAX_BRIDGE_PERCENTAGE)');
        
        console.log('\nProxy Settings (.env PROXY_USE):');
        console.log('  • true - Use proxy rotation from proxy.txt');
        console.log('  • false - Direct connection without proxy');
        console.log('\nUsage:');
        console.log('  node main.js');
        console.log('================================\n');
    }

    // Show interactive menu
    async showMenu() {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        console.log('\n🎯 === MAIN MENU ===');
        console.log('1. 🚀 Start Auto Bridge (Quick Start)');
        console.log('2. ⚙️ Configure & Start Bridge');
        console.log('3. 🔄 USDC/SUPR Swap Menu');
        console.log('4. 📊 View Wallet Info');
        console.log('5. 🔧 Bridge Settings');
        console.log('6. 📋 View Current Config');
        console.log('7. ❌ Exit Program');
        console.log('=====================\n');

        return new Promise((resolve) => {
            rl.question('🔥 Select option (1-7): ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });
    }

    // Show wallet information
    async showWalletInfo() {
        console.log('\n📊 === WALLET INFORMATION ===');
        
        try {
            this.loadPrivateKeys();
            console.log(`📂 Total Wallets: ${this.privateKeys.length}`);
            
            // Show each wallet info
            for (let i = 0; i < this.privateKeys.length; i++) {
                const wallet = new (require('ethers')).Wallet(this.privateKeys[i]);
                console.log(`\n🔑 Wallet ${i + 1}:`);
                console.log(`  Address: ${wallet.address}`);
                
                // Try to load wallet storage if exists
                const storageFile = path.join(__dirname, 'storage', `wallet_${wallet.address.toLowerCase()}.json`);
                if (fs.existsSync(storageFile)) {
                    const storage = JSON.parse(fs.readFileSync(storageFile, 'utf8'));
                    console.log(`  Chain Preference: ${storage.chainPreference || 'None'}`);
                    console.log(`  Bridge Count: ${storage.bridgeHistory?.length || 0}`);
                    console.log(`  Last Bridge: ${storage.lastBridgeDirection || 'None'}`);
                    console.log(`  Cooldown: ${storage.cooldown?.endTime ? new Date(storage.cooldown.endTime).toLocaleString() : 'None'}`);
                    console.log(`  User Agent: ${storage.userAgent ? 'Set' : 'Not set'}`);
                    console.log(`  Proxy: ${storage.proxy?.host || 'None'}`);
                } else {
                    console.log('  Storage: No data');
                }
            }
        } catch (error) {
            console.log(`❌ Error loading wallet info: ${error.message}`);
        }
        
        console.log('\n==========================');
        await this.waitForEnter();
    }

    // Show bridge settings menu
    async showBridgeSettings() {
        while (true) {
            console.log('\n⚙️ === BRIDGE SETTINGS ===');
            console.log(`Current Mode: ${process.env.BRIDGE_MODE || 'random_amount'}`);
            console.log('\n1. 💰 Set Fixed Amount Mode');
            console.log('2. 🎲 Set Random Amount Mode'); 
            console.log('3. 📊 Set Percentage Mode');
            console.log('4. 🔧 Advanced Settings');
            console.log('5. 🔙 Back to Main Menu');
            console.log('========================\n');

            const rl = readline.createInterface({
                input: process.stdin,
                output: process.stdout
            });

            const choice = await new Promise((resolve) => {
                rl.question('Select option (1-5): ', (answer) => {
                    rl.close();
                    resolve(answer.trim());
                });
            });

            switch (choice) {
                case '1':
                    await this.setFixedAmountMode();
                    break;
                case '2':
                    await this.setRandomAmountMode();
                    break;
                case '3':
                    await this.setPercentageMode();
                    break;
                case '4':
                    await this.showAdvancedSettings();
                    break;
                case '5':
                    return; // Back to main menu
                default:
                    console.log('❌ Invalid option. Please select 1-5');
                    break;
            }
        }
    }

    // Show current settings
    async showSettings() {
        console.log('\n📋 === CURRENT CONFIGURATION ===');
        console.log(`Bridge Mode: ${process.env.BRIDGE_MODE || 'random_amount'}`);
        console.log(`Min Bridge Amount: ${process.env.MIN_BRIDGE_ETH || '0.0001'} ETH`);
        console.log(`Max Bridge Amount: ${process.env.MAX_BRIDGE_ETH || '0.001'} ETH`);
        console.log(`Min Bridge %: ${process.env.MIN_BRIDGE_PERCENTAGE || '1'}%`);
        console.log(`Max Bridge %: ${process.env.MAX_BRIDGE_PERCENTAGE || '5'}%`);
        console.log(`Decimal Precision: ${process.env.DECIMAL_PRECISION || '4'}`);
        console.log(`Proxy Use: ${process.env.PROXY_USE || 'true'}`);
        console.log(`Cooldown SEED (min): ${(parseInt(process.env.COOLDOWN_SEED_MIN_MS) || 1800000) / 60000} min`);
        console.log(`Cooldown SEED (max): ${(parseInt(process.env.COOLDOWN_SEED_MAX_MS) || 3600000) / 60000} min`);
        console.log(`Cooldown BASE (min): ${(parseInt(process.env.COOLDOWN_BASE_MIN_MS) || 10000) / 1000} sec`);
        console.log(`Cooldown BASE (max): ${(parseInt(process.env.COOLDOWN_BASE_MAX_MS) || 60000) / 1000} sec`);
        console.log('===============================');
        await this.waitForEnter();
    }

    // Set fixed amount mode
    async setFixedAmountMode() {
        console.log('\n💰 === FIXED AMOUNT MODE ===');
        console.log('Bridge the same amount every time');
        
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const amount = await new Promise((resolve) => {
            rl.question('Enter fixed amount (ETH): ', (answer) => {
                resolve(answer.trim());
            });
        });

        rl.close();

        if (amount && !isNaN(parseFloat(amount))) {
            this.updateEnvFile('BRIDGE_MODE', 'fix_amount');
            this.updateEnvFile('MIN_BRIDGE_ETH', amount);
            console.log(`✅ Fixed amount mode set to ${amount} ETH`);
        } else {
            console.log('❌ Invalid amount');
        }
        
        await this.waitForEnter();
    }

    // Set random amount mode
    async setRandomAmountMode() {
        console.log('\n🎲 === RANDOM AMOUNT MODE ===');
        console.log('Bridge random amount between min and max');
        
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const minAmount = await new Promise((resolve) => {
            rl.question('Enter minimum amount (ETH): ', (answer) => {
                resolve(answer.trim());
            });
        });

        const maxAmount = await new Promise((resolve) => {
            rl.question('Enter maximum amount (ETH): ', (answer) => {
                resolve(answer.trim());
            });
        });

        rl.close();

        if (minAmount && maxAmount && !isNaN(parseFloat(minAmount)) && !isNaN(parseFloat(maxAmount))) {
            if (parseFloat(minAmount) < parseFloat(maxAmount)) {
                this.updateEnvFile('BRIDGE_MODE', 'random_amount');
                this.updateEnvFile('MIN_BRIDGE_ETH', minAmount);
                this.updateEnvFile('MAX_BRIDGE_ETH', maxAmount);
                console.log(`✅ Random amount mode set: ${minAmount} - ${maxAmount} ETH`);
            } else {
                console.log('❌ Min amount must be less than max amount');
            }
        } else {
            console.log('❌ Invalid amounts');
        }
        
        await this.waitForEnter();
    }

    // Set percentage mode
    async setPercentageMode() {
        console.log('\n📊 === PERCENTAGE MODE ===');
        console.log('Bridge random percentage of wallet balance');
        
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const minPercent = await new Promise((resolve) => {
            rl.question('Enter minimum percentage (1-100): ', (answer) => {
                resolve(answer.trim());
            });
        });

        const maxPercent = await new Promise((resolve) => {
            rl.question('Enter maximum percentage (1-100): ', (answer) => {
                resolve(answer.trim());
            });
        });

        rl.close();

        if (minPercent && maxPercent && !isNaN(parseFloat(minPercent)) && !isNaN(parseFloat(maxPercent))) {
            const min = parseFloat(minPercent);
            const max = parseFloat(maxPercent);
            if (min >= 1 && max <= 100 && min < max) {
                this.updateEnvFile('BRIDGE_MODE', 'random_percentage');
                this.updateEnvFile('MIN_BRIDGE_PERCENTAGE', minPercent);
                this.updateEnvFile('MAX_BRIDGE_PERCENTAGE', maxPercent);
                console.log(`✅ Percentage mode set: ${minPercent}% - ${maxPercent}%`);
            } else {
                console.log('❌ Invalid percentage range (1-100, min < max)');
            }
        } else {
            console.log('❌ Invalid percentages');
        }
        
        await this.waitForEnter();
    }

    // Show advanced settings
    async showAdvancedSettings() {
        console.log('\n🔧 === ADVANCED SETTINGS ===');
        console.log('1. 🎯 Set Decimal Precision');
        console.log('2. ⏰ Set Cooldown Times');
        console.log('3. 🌐 Proxy Settings');
        console.log('4. 🔙 Back');
        
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const choice = await new Promise((resolve) => {
            rl.question('Select option (1-4): ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });

        switch (choice) {
            case '1':
                await this.setDecimalPrecision();
                break;
            case '2':
                await this.setCooldownTimes();
                break;
            case '3':
                await this.setProxySettings();
                break;
            case '4':
                return;
            default:
                console.log('❌ Invalid option');
                break;
        }
    }

    // Set decimal precision
    async setDecimalPrecision() {
        console.log('\n🎯 === DECIMAL PRECISION ===');
        console.log('Number of decimal places for bridge amounts');
        
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const precision = await new Promise((resolve) => {
            rl.question('Enter precision (1-8): ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });

        const prec = parseInt(precision);
        if (prec >= 1 && prec <= 8) {
            this.updateEnvFile('DECIMAL_PRECISION', precision);
            console.log(`✅ Decimal precision set to ${precision}`);
        } else {
            console.log('❌ Invalid precision (1-8)');
        }
        
        await this.waitForEnter();
    }

    // Set cooldown times
    async setCooldownTimes() {
        console.log('\n⏰ === COOLDOWN SETTINGS ===');
        console.log('Current cooldowns:');
        console.log(`SEED: ${(parseInt(process.env.COOLDOWN_SEED_MIN_MS) || 1800000) / 60000}-${(parseInt(process.env.COOLDOWN_SEED_MAX_MS) || 3600000) / 60000} min`);
        console.log(`BASE: ${(parseInt(process.env.COOLDOWN_BASE_MIN_MS) || 10000) / 1000}-${(parseInt(process.env.COOLDOWN_BASE_MAX_MS) || 60000) / 1000} sec`);
        console.log('\n⚠️ Modify .env file directly for cooldown changes');
        await this.waitForEnter();
    }

    // Set proxy settings
    async setProxySettings() {
        console.log('\n🌐 === PROXY SETTINGS ===');
        console.log(`Current: ${process.env.PROXY_USE || 'true'}`);
        
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const useProxy = await new Promise((resolve) => {
            rl.question('Use proxy? (true/false): ', (answer) => {
                rl.close();
                resolve(answer.trim().toLowerCase());
            });
        });

        if (useProxy === 'true' || useProxy === 'false') {
            this.updateEnvFile('PROXY_USE', useProxy);
            console.log(`✅ Proxy usage set to ${useProxy}`);
        } else {
            console.log('❌ Invalid option (true/false)');
        }
        
        await this.waitForEnter();
    }

    // Configure and start bridge with custom settings
    async configureAndStart() {
        console.log('\n⚙️ === CONFIGURE & START BRIDGE ===');
        
        try {
            // Load wallets first
            this.loadPrivateKeys();
            
            // Step 1: Select starting wallet
            const startWallet = await this.selectStartingWallet();
            if (!startWallet) return;
            
            // Step 2: Select starting chain for the selected wallet
            const startChain = await this.selectStartingChain();
            if (!startChain) return;
            
            // Step 3: Show bridge flow preview
            await this.showBridgeFlowPreview(startWallet, startChain);
            
            // Step 4: Confirm and start
            const confirm = await this.confirmStart();
            if (confirm) {
                console.log('\n🚀 Starting configured bridge...');
                console.log('🔄 Starting in 3 seconds... (Press Ctrl+C to cancel)');
                await new Promise(resolve => setTimeout(resolve, 3000));
                
                // Set the starting configuration
                this.startingWallet = startWallet;
                this.startingChain = startChain;
                
                await this.start();
            }
            
        } catch (error) {
            console.log(`❌ Configuration error: ${error.message}`);
            await this.waitForEnter();
        }
    }

    // Select starting wallet
    async selectStartingWallet() {
        console.log('\n📋 === SELECT STARTING WALLET ===');
        console.log('Available wallets:');
        
        for (let i = 0; i < this.privateKeys.length; i++) {
            const wallet = new (require('ethers')).Wallet(this.privateKeys[i]);
            console.log(`${i + 1}. ${wallet.address}`);
        }
        
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const choice = await new Promise((resolve) => {
            rl.question(`\nSelect wallet (1-${this.privateKeys.length}): `, (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });

        const walletIndex = parseInt(choice) - 1;
        if (walletIndex >= 0 && walletIndex < this.privateKeys.length) {
            const wallet = new (require('ethers')).Wallet(this.privateKeys[walletIndex]);
            console.log(`✅ Selected wallet: ${wallet.address}`);
            return walletIndex;
        } else {
            console.log('❌ Invalid wallet selection');
            return null;
        }
    }

    // Select starting chain
    async selectStartingChain() {
        console.log('\n🌐 === SELECT STARTING CHAIN ===');
        console.log('Available chains:');
        console.log('1. 🟦 ETH (Ethereum Mainnet)');
        console.log('2. 🔵 BASE (Base Network)');
        console.log('3. 🌱 SEED (Superseed Network)');
        
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const choice = await new Promise((resolve) => {
            rl.question('\nSelect starting chain (1-3): ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });

        const chains = ['ETH', 'BASE', 'SEED'];
        const chainIndex = parseInt(choice) - 1;
        
        if (chainIndex >= 0 && chainIndex < chains.length) {
            const selectedChain = chains[chainIndex];
            console.log(`✅ Selected starting chain: ${selectedChain}`);
            return selectedChain;
        } else {
            console.log('❌ Invalid chain selection');
            return null;
        }
    }

    // Show bridge flow preview
    async showBridgeFlowPreview(startWallet, startChain) {
        console.log('\n📊 === BRIDGE FLOW PREVIEW ===');
        const wallet = new (require('ethers')).Wallet(this.privateKeys[startWallet]);
        console.log(`Starting wallet: ${wallet.address}`);
        console.log(`Starting chain: ${startChain}`);
        
        console.log('\n🔄 Bridge flow pattern:');
        console.log(`Wallet ${startWallet + 1}: Starts from ${startChain}`);
        
        // Show next few wallets pattern
        for (let i = 1; i < Math.min(5, this.privateKeys.length); i++) {
            const nextWalletIndex = (startWallet + i) % this.privateKeys.length;
            const nextWallet = new (require('ethers')).Wallet(this.privateKeys[nextWalletIndex]);
            console.log(`Wallet ${nextWalletIndex + 1}: BASE → SEED → BASE pattern`);
        }
        
        console.log('\n📈 Bridge strategy:');
        console.log('• Selected wallet starts from chosen chain');
        console.log('• Other wallets follow BASE → SEED → BASE pattern');
        console.log('• After all wallets complete, cycle repeats');
        console.log('• Each wallet maintains its own cooldown timer');
        
        console.log('\n⏰ Cooldown times:');
        console.log(`• SEED: ${(parseInt(process.env.COOLDOWN_SEED_MIN_MS) || 1800000) / 60000}-${(parseInt(process.env.COOLDOWN_SEED_MAX_MS) || 3600000) / 60000} minutes`);
        console.log(`• BASE: ${(parseInt(process.env.COOLDOWN_BASE_MIN_MS) || 10000) / 1000}-${(parseInt(process.env.COOLDOWN_BASE_MAX_MS) || 60000) / 1000} seconds`);
    }

    // Confirm start
    async confirmStart() {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const confirm = await new Promise((resolve) => {
            rl.question('\n❓ Start bridge with this configuration? (y/n): ', (answer) => {
                rl.close();
                resolve(answer.trim().toLowerCase());
            });
        });

        return confirm === 'y' || confirm === 'yes';
    }

    // Select quick start mode - Choose mode but use existing values
    async selectQuickStartMode() {
        console.log('\n⚡ === QUICK START SETUP ===');
        console.log('Select bridge amount mode:');
        console.log('1. 💰 Fixed Amount');
        console.log('2. 🎲 Random Amount');
        console.log('3. 📊 Percentage of Balance');
        console.log('4. 🔙 Back to Main Menu');
        console.log('========================\n');

        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const choice = await new Promise((resolve) => {
            rl.question('Select option (1-4): ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });

        switch (choice) {
            case '1':
                return await this.quickSetFixedAmountFromEnv();
            case '2':
                return await this.quickSetRandomAmountFromEnv();
            case '3':
                return await this.quickSetPercentageFromEnv();
            case '4':
                return false; // Back to main menu
            default:
                console.log('❌ Invalid option');
                return false;
        }
    }

    // Quick set fixed amount with user input
    async quickSetFixedAmountFromEnv() {
        console.log('\n💰 === FIXED AMOUNT MODE ===');
        
        const currentAmount = process.env.MIN_BRIDGE_ETH || '0.001';
        console.log(`📋 Current value from .env: MIN_BRIDGE_ETH=${currentAmount} ETH`);
        
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const newAmount = await new Promise((resolve) => {
            rl.question('Enter fixed amount (ETH) or press Enter to use current: ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });

        let finalAmount = currentAmount;
        if (newAmount && !isNaN(parseFloat(newAmount)) && parseFloat(newAmount) > 0) {
            finalAmount = newAmount;
            this.updateEnvFile('MIN_BRIDGE_ETH', finalAmount);
            console.log(`✅ Updated fixed amount to: ${finalAmount} ETH`);
        } else if (newAmount && newAmount !== '') {
            console.log('❌ Invalid amount, using current value');
        } else {
            console.log(`✅ Using current amount: ${finalAmount} ETH`);
        }
        
        this.updateEnvFile('BRIDGE_MODE', 'fix_amount');
        console.log(`✅ Quick Start: Fixed amount ${finalAmount} ETH`);
        return true;
    }

    // Quick set random amount using existing .env values
    async quickSetRandomAmountFromEnv() {
        console.log('\n🎲 === RANDOM AMOUNT MODE ===');
        
        const minAmount = process.env.MIN_BRIDGE_ETH || '0.001';
        const maxAmount = process.env.MAX_BRIDGE_ETH || '0.1';
        
        console.log(`✅ Using random range: ${minAmount} - ${maxAmount} ETH`);
        console.log(`📋 Current values from .env:`);
        console.log(`   MIN_BRIDGE_ETH=${minAmount}`);
        console.log(`   MAX_BRIDGE_ETH=${maxAmount}`);
        
        this.updateEnvFile('BRIDGE_MODE', 'random_amount');
        console.log(`✅ Quick Start: Random amount ${minAmount} - ${maxAmount} ETH`);
        return true;
    }

    // Quick set percentage using existing .env values
    async quickSetPercentageFromEnv() {
        console.log('\n📊 === PERCENTAGE MODE ===');
        
        const minPercent = process.env.MIN_BRIDGE_PERCENTAGE || '90';
        const maxPercent = process.env.MAX_BRIDGE_PERCENTAGE || '95';
        
        console.log(`✅ Using percentage range: ${minPercent}% - ${maxPercent}%`);
        console.log(`📋 Current values from .env:`);
        console.log(`   MIN_BRIDGE_PERCENTAGE=${minPercent}%`);
        console.log(`   MAX_BRIDGE_PERCENTAGE=${maxPercent}%`);
        
        this.updateEnvFile('BRIDGE_MODE', 'random_percentage');
        console.log(`✅ Quick Start: Percentage ${minPercent}% - ${maxPercent}%`);
        return true;
    }



    // Update .env file
    updateEnvFile(key, value) {
        const envPath = path.join(__dirname, '.env');
        let envContent = '';
        
        if (fs.existsSync(envPath)) {
            envContent = fs.readFileSync(envPath, 'utf8');
        }

        const lines = envContent.split('\n');
        let found = false;
        
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].startsWith(`${key}=`)) {
                lines[i] = `${key}=${value}`;
                found = true;
                break;
            }
        }
        
        if (!found) {
            lines.push(`${key}=${value}`);
        }
        
        fs.writeFileSync(envPath, lines.join('\n'));
        
        // Update process.env
        process.env[key] = value;
    }

    // Show USDC/SUPR swap menu
    async showSwapMenu() {
        while (true) {
            console.log('\n🔄 === USDC/SUPR SWAP MENU ===');
            console.log('Main Modes:');
            console.log('1. 💰 Fix Amount Swap');
            console.log('2. 🎲 Random Amount Swap');
            console.log('3. 📊 Percentage Amount Swap');
            console.log('4. 🔙 Back to Main Menu');
            console.log('=============================\n');

            const rl = readline.createInterface({
                input: process.stdin,
                output: process.stdout
            });

            const choice = await new Promise((resolve) => {
                rl.question('Select swap mode (1-4): ', (answer) => {
                    rl.close();
                    resolve(answer.trim());
                });
            });

            switch (choice) {
                case '1':
                    await this.showFixAmountSwapMenu();
                    break;
                case '2':
                    await this.showRandomAmountSwapMenu();
                    break;
                case '3':
                    await this.showPercentageSwapMenu();
                    break;
                case '4':
                    return; // Back to main menu
                default:
                    console.log('❌ Invalid option. Please select 1-4');
                    break;
            }
        }
    }

    // Show fix amount swap submenu
    async showFixAmountSwapMenu() {
        console.log('\n💰 === FIX AMOUNT SWAP ===');
        console.log('1. 🔄 USDC -> SUPR');
        console.log('2. 🔄 SUPR -> USDC');
        console.log('3. 🔄 USDC -> SUPR -> USDC (Round Trip)');
        console.log('4. 🔙 Back');
        console.log('========================\n');

        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const choice = await new Promise((resolve) => {
            rl.question('Select swap direction (1-4): ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });

        if (choice === '4') return;

        // Get amount
        const rl2 = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const amount = await new Promise((resolve) => {
            rl2.question('Enter amount: ', (answer) => {
                rl2.close();
                resolve(answer.trim());
            });
        });

        if (!amount || isNaN(parseFloat(amount))) {
            console.log('❌ Invalid amount');
            await this.waitForEnter();
            return;
        }

        await this.executeSwapForAllWallets(choice, 'fix', parseFloat(amount));
    }

    // Show random amount swap submenu
    async showRandomAmountSwapMenu() {
        console.log('\n🎲 === RANDOM AMOUNT SWAP ===');
        console.log('1. 🔄 USDC -> SUPR');
        console.log('2. 🔄 SUPR -> USDC');
        console.log('3. 🔄 USDC -> SUPR -> USDC (Round Trip)');
        console.log('4. 🔙 Back');
        console.log('==========================\n');

        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const choice = await new Promise((resolve) => {
            rl.question('Select swap direction (1-4): ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });

        if (choice === '4') return;

        // Get min amount
        const rl2 = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const minAmount = await new Promise((resolve) => {
            rl2.question('Enter minimum amount: ', (answer) => {
                rl2.close();
                resolve(answer.trim());
            });
        });

        // Get max amount
        const rl3 = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const maxAmount = await new Promise((resolve) => {
            rl3.question('Enter maximum amount: ', (answer) => {
                rl3.close();
                resolve(answer.trim());
            });
        });

        if (!minAmount || !maxAmount || isNaN(parseFloat(minAmount)) || isNaN(parseFloat(maxAmount))) {
            console.log('❌ Invalid amounts');
            await this.waitForEnter();
            return;
        }

        if (parseFloat(minAmount) >= parseFloat(maxAmount)) {
            console.log('❌ Min amount must be less than max amount');
            await this.waitForEnter();
            return;
        }

        await this.executeSwapForAllWallets(choice, 'random', {
            min: parseFloat(minAmount),
            max: parseFloat(maxAmount)
        });
    }

    // Show percentage swap submenu
    async showPercentageSwapMenu() {
        console.log('\n📊 === PERCENTAGE AMOUNT SWAP ===');
        console.log('1. 🔄 USDC -> SUPR');
        console.log('2. 🔄 SUPR -> USDC');
        console.log('3. 🔄 USDC -> SUPR -> USDC (Round Trip)');
        console.log('4. 🔙 Back');
        console.log('==============================\n');

        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const choice = await new Promise((resolve) => {
            rl.question('Select swap direction (1-4): ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });

        if (choice === '4') return;

        // Get percentage
        const rl2 = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const percentage = await new Promise((resolve) => {
            rl2.question('Enter percentage (1-100): ', (answer) => {
                rl2.close();
                resolve(answer.trim());
            });
        });

        const percentNum = parseFloat(percentage);
        if (!percentage || isNaN(percentNum) || percentNum < 1 || percentNum > 100) {
            console.log('❌ Invalid percentage (must be 1-100)');
            await this.waitForEnter();
            return;
        }

        await this.executeSwapForAllWallets(choice, 'percentage', percentNum);
    }

    // Execute swap for all wallets
    async executeSwapForAllWallets(direction, mode, amount) {
        try {
            console.log('\n🚀 === EXECUTING SWAPS ===');
            
            // Initialize swap manager
            if (!this.swapManager) {
                this.swapManager = new SwapManager();
                const initialized = await this.swapManager.initialize();
                if (!initialized) {
                    console.log('❌ Failed to initialize swap manager');
                    await this.waitForEnter();
                    return;
                }
            }

            // Load private keys
            if (!this.loadPrivateKeys()) {
                console.log('❌ Failed to load private keys');
                await this.waitForEnter();
                return;
            }

            console.log(`📊 Processing ${this.privateKeys.length} wallets`);
            console.log(`🔄 Direction: ${this.getDirectionText(direction)}`);
            console.log(`⚙️ Mode: ${mode}`);
            console.log(`💰 Amount: ${this.getAmountText(mode, amount)}`);

            let successCount = 0;
            let failedCount = 0;

            // Process each wallet
            for (let i = 0; i < this.privateKeys.length; i++) {
                const privateKey = this.privateKeys[i];
                const wallet = new ethers.Wallet(privateKey);
                
                console.log(`\n💼 Processing wallet ${i + 1}/${this.privateKeys.length}: ${wallet.address.slice(0, 8)}...`);

                try {
                    let swapAmount;
                    
                    // Calculate amount based on mode
                    if (mode === 'fix') {
                        swapAmount = amount;
                    } else if (mode === 'random') {
                        swapAmount = this.swapManager.getRandomAmount(amount.min, amount.max);
                        console.log(`🎲 Random amount: ${swapAmount}`);
                    } else if (mode === 'percentage') {
                        const tokenAddress = direction === '1' ? '0xC316C8252B5F2176d0135Ebb0999E99296998F2e' : '0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B';
                        swapAmount = await this.swapManager.getPercentageAmount(wallet.address, tokenAddress, amount);
                        if (!swapAmount) {
                            console.log('❌ Failed to calculate percentage amount');
                            failedCount++;
                            continue;
                        }
                        console.log(`📊 Percentage amount (${amount}%): ${swapAmount}`);
                    }

                    // Execute swap based on direction
                    let result;
                    if (direction === '1') {
                        // USDC -> SUPR
                        result = await this.swapManager.swapUSDCToSUPR(privateKey, swapAmount);
                    } else if (direction === '2') {
                        // SUPR -> USDC
                        result = await this.swapManager.swapSUPRToUSDC(privateKey, swapAmount);
                    } else if (direction === '3') {
                        // Round trip
                        result = await this.swapManager.swapRoundTrip(privateKey, swapAmount);
                    }

                    if (result && result.success) {
                        successCount++;
                        console.log(`✅ Wallet ${i + 1} swap successful`);
                        if (result.hash) {
                            console.log(`🧾 Transaction: ${result.hash}`);
                        }
                    } else {
                        failedCount++;
                        console.log(`❌ Wallet ${i + 1} swap failed: ${result?.error || 'Unknown error'}`);
                    }

                    // Add delay between wallets
                    if (i < this.privateKeys.length - 1) {
                        const delay = 3000 + Math.random() * 5000; // 3-8 seconds
                        console.log(`⏳ Waiting ${Math.round(delay/1000)}s before next wallet...`);
                        await new Promise(resolve => setTimeout(resolve, delay));
                    }

                } catch (error) {
                    failedCount++;
                    console.log(`❌ Error processing wallet ${i + 1}: ${error.message}`);
                }
            }

            // Display results
            console.log(`\n🏁 === SWAP RESULTS ===`);
            console.log(`✅ Successful swaps: ${successCount}`);
            console.log(`❌ Failed swaps: ${failedCount}`);
            console.log(`📊 Total wallets: ${this.privateKeys.length}`);
            console.log(`📈 Success rate: ${Math.round((successCount / this.privateKeys.length) * 100)}%`);

        } catch (error) {
            console.log(`❌ Error executing swaps: ${error.message}`);
        }

        await this.waitForEnter();
    }

    // Get direction text for display
    getDirectionText(direction) {
        switch (direction) {
            case '1': return 'USDC -> SUPR';
            case '2': return 'SUPR -> USDC';
            case '3': return 'USDC -> SUPR -> USDC (Round Trip)';
            default: return 'Unknown';
        }
    }

    // Get amount text for display
    getAmountText(mode, amount) {
        switch (mode) {
            case 'fix': return `${amount} (fixed)`;
            case 'random': return `${amount.min} - ${amount.max} (random)`;
            case 'percentage': return `${amount}% of balance`;
            default: return 'Unknown';
        }
    }

    // Wait for user to press Enter
    async waitForEnter() {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        return new Promise((resolve) => {
            rl.question('\n👉 Press Enter to continue...', () => {
                rl.close();
                resolve();
            });
        });
    }
}

// Main execution
async function main() {
    const bot = new SuperseedBridgeBot();
    
    // Handle command line arguments
    const args = process.argv.slice(2);
    if (args.includes('--help') || args.includes('-h')) {
        bot.showHelp();
        return;
    }
    
    // Handle graceful shutdown
    process.on('SIGINT', () => {
        console.log('\n🛑 Received shutdown signal...');
        bot.stop();
        process.exit(0);
    });
    
    // Select mode first
    const modeSelected = await bot.selectMode();
    if (!modeSelected) {
        return;
    }

    // Show main menu
    const menuChoice = await bot.showMainMenu();
    
    if (menuChoice === 'login') {
        await bot.loginProcess();
        return;
    } else if (menuChoice === 'bridge') {
        // Continue to bridge process
    } else if (menuChoice === 'swap') {
        // Initialize swap manager and show swap menu
        await bot.showSwapMenu();
        return;
    }
    
    // Show help and interactive menu loop
    bot.showHelp();
    
    // Menu loop
    while (true) {
        const choice = await bot.showMenu();
        
        // Handle user choice
        switch (choice) {
            case '1':
                console.log('🚀 Starting Auto Bridge (Quick Start)...');
                const quickMode = await bot.selectQuickStartMode();
                if (quickMode) {
                    console.log('🔄 Starting in 3 seconds... (Press Ctrl+C to cancel)');
                    await new Promise(resolve => setTimeout(resolve, 3000));
                    await bot.start();
                } else {
                    console.log('🔙 Returning to main menu...');
                }
                break; // Continue to menu instead of exit
                
            case '2':
                await bot.configureAndStart();
                return; // Exit after starting bot
                
            case '3':
                await bot.showSwapMenu();
                break;
                
            case '4':
                await bot.showWalletInfo();
                break;
                
            case '5':
                await bot.showBridgeSettings();
                break;
                
            case '6':
                await bot.showSettings();
                break;
                
            case '7':
                console.log('👋 Exiting program...');
                process.exit(0);
                break;
                
            default:
                console.log('❌ Invalid option. Please select 1-7');
                break;
        }
    }
}

// Error handling
process.on('unhandledRejection', (reason, promise) => {
    console.log('❌ Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
    console.log('❌ Uncaught Exception:', error);
    process.exit(1);
});

// Start the bot
if (require.main === module) {
    main().catch(console.error);
}

module.exports = SuperseedBridgeBot;
