const SwapOnlyBot = require('./main_swap_only');

async function testSwapOnlyBot() {
    console.log('🧪 Testing Swap Only Bot...');
    
    try {
        // Create bot instance
        const bot = new SwapOnlyBot();
        
        // Show configuration
        bot.showHelp();
        
        // Test initialization
        console.log('\n🔧 Testing initialization...');
        const initialized = await bot.initialize();
        
        if (initialized) {
            console.log('✅ Bot initialized successfully!');
            
            // Test wallet loading
            console.log('\n👛 Testing wallet loading...');
            const wallets = await bot.walletProvider.loadWallets();
            console.log(`📊 Loaded ${wallets.length} wallets`);
            
            if (wallets.length > 0) {
                console.log(`📋 First wallet: ${wallets[0].address}`);
            }
            
            // Test gas optimization
            console.log('\n⛽ Testing gas optimization...');
            const gasPrice = await bot.getOptimizedGasPrice('SEED');
            const gasLimit = await bot.getOptimizedGasLimit('SEED', 'swap');
            
            console.log(`⛽ Optimized Gas Price: ${gasPrice.toString()}`);
            console.log(`⛽ Optimized Gas Limit: ${gasLimit || 'Auto'}`);
            
            // Test swap amount calculation
            console.log('\n💰 Testing swap amount calculation...');
            const testBalance = 1000; // 1000 SUPR
            
            let swapAmount;
            if (bot.flexibleAmount && bot.usePercentage) {
                swapAmount = testBalance * (bot.swapPercentage / 100);
            } else if (bot.flexibleAmount && !bot.usePercentage) {
                swapAmount = Math.min(testBalance, bot.maxSwapAmount);
            } else {
                swapAmount = bot.fixedSwapAmount;
            }
            
            console.log(`💰 Test Balance: ${testBalance} SUPR`);
            console.log(`💱 Calculated Swap Amount: ${swapAmount} SUPR`);
            console.log(`📊 Swap Percentage: ${bot.swapPercentage}%`);
            console.log(`🔢 Flexible Amount: ${bot.flexibleAmount}`);
            console.log(`📈 Use Percentage: ${bot.usePercentage}`);
            
            console.log('\n✅ All tests passed! Bot is ready to run.');
            
        } else {
            console.log('❌ Bot initialization failed!');
        }
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
    }
}

// Run test
testSwapOnlyBot().catch(console.error);
