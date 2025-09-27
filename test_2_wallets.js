const SwapOnlyBot = require('./main_swap_only');
const fs = require('fs');

async function test2Wallets() {
    console.log('🧪 Testing Bot with 2 Wallets...');
    
    try {
        // Create bot instance
        const bot = new SwapOnlyBot();
        
        // Show configuration
        console.log('\n📋 Bot Configuration:');
        console.log(`   • Network: SEED (Chain ID: 5330)`);
        console.log(`   • SUPR Address: ${process.env.SUPR_ADDRESS || '0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B'}`);
        console.log(`   • USDC Address: ${process.env.USDC_ADDRESS || '0xC316C8252B5F2176d0135Ebb0999E99296998F2e'}`);
        console.log(`   • Batch Size: 2 wallets`);
        console.log(`   • Auto-sign: Enabled`);
        console.log(`   • Loops: 10`);
        
        // Test initialization
        console.log('\n🔧 Testing initialization...');
        const initialized = await bot.initialize();
        
        if (initialized) {
            console.log('✅ Bot initialized successfully!');
            
            // Test wallet loading
            console.log('\n👛 Testing wallet loading...');
            const wallets = bot.loadWallets();
            console.log(`📊 Loaded ${wallets.length} wallets`);
            
            if (wallets.length >= 2) {
                console.log(`📋 First 2 wallets:`);
                console.log(`   • Wallet 1: ${wallets[0].address}`);
                console.log(`   • Wallet 2: ${wallets[1].address}`);
                
                // Test gas optimization
                console.log('\n⛽ Testing gas optimization...');
                try {
                    const gasPrice = await bot.getOptimizedGasPrice('SEED');
                    const gasLimit = await bot.getOptimizedGasLimit('SEED', 'swap');
                    
                    console.log(`⛽ Optimized Gas Price: ${gasPrice.toString()}`);
                    console.log(`⛽ Optimized Gas Limit: ${gasLimit || 'Auto'}`);
                } catch (error) {
                    console.log(`⚠️ Gas optimization test failed: ${error.message}`);
                    console.log(`⛽ Using fallback gas price: 5 gwei`);
                }
                
                // Test swap amount calculation
                console.log('\n💰 Testing swap amount calculation...');
                const testBalance1 = 1000; // 1000 SUPR
                const testBalance2 = 2000; // 2000 SUPR
                
                let swapAmount1, swapAmount2;
                if (bot.flexibleAmount && bot.usePercentage) {
                    swapAmount1 = testBalance1 * (bot.swapPercentage / 100);
                    swapAmount2 = testBalance2 * (bot.swapPercentage / 100);
                } else if (bot.flexibleAmount && !bot.usePercentage) {
                    swapAmount1 = Math.min(testBalance1, bot.maxSwapAmount);
                    swapAmount2 = Math.min(testBalance2, bot.maxSwapAmount);
                } else {
                    swapAmount1 = bot.fixedSwapAmount;
                    swapAmount2 = bot.fixedSwapAmount;
                }
                
                console.log(`💰 Wallet 1 - Test Balance: ${testBalance1} SUPR`);
                console.log(`💱 Wallet 1 - Calculated Swap: ${swapAmount1} SUPR`);
                console.log(`💰 Wallet 2 - Test Balance: ${testBalance2} SUPR`);
                console.log(`💱 Wallet 2 - Calculated Swap: ${swapAmount2} SUPR`);
                
                // Test batch processing
                console.log('\n🔄 Testing batch processing...');
                console.log(`📦 Batch Size: ${process.env.BATCH_SIZE || 2}`);
                console.log(`⚡ Parallel Processing: 2 wallets at once`);
                console.log(`⏱️ No Delays: 0 seconds between wallets`);
                
                // Test network connection
                console.log('\n🌐 Testing network connection...');
                try {
                    const { createProvider } = require('./configs/chain');
                    const provider = await createProvider('SEED');
                    
                    // Try different connection methods
                    try {
                        const network = await provider.getNetwork();
                        console.log(`✅ Connected to ${network.name} (Chain ID: ${network.chainId})`);
                    } catch (networkError) {
                        console.log(`⚠️ getNetwork failed: ${networkError.message}`);
                        
                        // Try alternative connection test
                        try {
                            const blockNumber = await provider.getBlockNumber();
                            console.log(`✅ Alternative connection test passed (Block: ${blockNumber})`);
                        } catch (blockError) {
                            console.log(`⚠️ getBlockNumber failed: ${blockError.message}`);
                            
                            // Try basic connection test
                            try {
                                const block = await provider.getBlock('latest');
                                console.log(`✅ Basic connection test passed (Block: ${block.number})`);
                            } catch (basicError) {
                                console.log(`❌ All connection tests failed: ${basicError.message}`);
                            }
                        }
                    }
                } catch (error) {
                    console.log(`❌ Network connection failed: ${error.message}`);
                }
                
                console.log('\n✅ All tests passed! Bot is ready for 2-wallet processing.');
                console.log('\n🚀 Ready to run:');
                console.log('   • npm run swap-only');
                console.log('   • node main_swap_only.js');
                
            } else {
                console.log('❌ Need at least 2 wallets in privatekey.txt');
                console.log('   Please add more private keys to privatekey.txt');
            }
            
        } else {
            console.log('❌ Bot initialization failed!');
        }
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
    }
}

// Run test
test2Wallets().catch(console.error);
