const AutoSwapMonitor = require('./auto_swap_monitor');
const { ethers } = require('ethers');
const { createProvider } = require('./configs/chain');

// Load environment variables
require('dotenv').config({ path: '.env_auto_swap' });

class AutoSwapTester {
    constructor() {
        this.monitor = null;
        this.testWallets = [];
        this.testResults = {
            totalTests: 0,
            passedTests: 0,
            failedTests: 0,
            tests: []
        };
    }

    async initialize() {
        try {
            console.log('🧪 Initializing Auto Swap Tester...');
            
            // Initialize monitor
            this.monitor = new AutoSwapMonitor();
            const initialized = await this.monitor.initialize();
            
            if (!initialized) {
                throw new Error('Failed to initialize monitor');
            }
            
            // Load test wallets
            this.testWallets = this.monitor.loadWallets();
            
            if (this.testWallets.length === 0) {
                throw new Error('No test wallets found');
            }
            
            console.log(`✅ Tester initialized with ${this.testWallets.length} test wallets`);
            return true;
        } catch (error) {
            console.error('❌ Failed to initialize tester:', error.message);
            return false;
        }
    }

    async testWalletBalanceCheck() {
        const testName = 'Wallet Balance Check';
        console.log(`\n🧪 Testing: ${testName}`);
        
        try {
            const wallet = this.testWallets[0];
            const balanceResult = await this.monitor.checkWalletBalance(wallet);
            
            if (balanceResult.success) {
                console.log(`✅ ${testName} passed - Balance: ${balanceResult.balance} SUPR`);
                this.recordTest(testName, true, `Balance: ${balanceResult.balance} SUPR`);
                return true;
            } else {
                console.log(`❌ ${testName} failed - ${balanceResult.error}`);
                this.recordTest(testName, false, balanceResult.error);
                return false;
            }
        } catch (error) {
            console.log(`❌ ${testName} error - ${error.message}`);
            this.recordTest(testName, false, error.message);
            return false;
        }
    }

    async testSwapManager() {
        const testName = 'Swap Manager Initialization';
        console.log(`\n🧪 Testing: ${testName}`);
        
        try {
            if (this.monitor.swapManager) {
                console.log(`✅ ${testName} passed - Swap manager initialized`);
                this.recordTest(testName, true, 'Swap manager initialized successfully');
                return true;
            } else {
                console.log(`❌ ${testName} failed - Swap manager not initialized`);
                this.recordTest(testName, false, 'Swap manager not initialized');
                return false;
            }
        } catch (error) {
            console.log(`❌ ${testName} error - ${error.message}`);
            this.recordTest(testName, false, error.message);
            return false;
        }
    }

    async testDirectSwapManager() {
        const testName = 'Direct Swap Manager Initialization';
        console.log(`\n🧪 Testing: ${testName}`);
        
        try {
            if (this.monitor.directSwapManager) {
                console.log(`✅ ${testName} passed - Direct swap manager initialized`);
                this.recordTest(testName, true, 'Direct swap manager initialized successfully');
                return true;
            } else {
                console.log(`❌ ${testName} failed - Direct swap manager not initialized`);
                this.recordTest(testName, false, 'Direct swap manager not initialized');
                return false;
            }
        } catch (error) {
            console.log(`❌ ${testName} error - ${error.message}`);
            this.recordTest(testName, false, error.message);
            return false;
        }
    }

    async testPriceFetcher() {
        const testName = 'Price Fetcher Initialization';
        console.log(`\n🧪 Testing: ${testName}`);
        
        try {
            if (this.monitor.priceFetcher) {
                console.log(`✅ ${testName} passed - Price fetcher initialized`);
                this.recordTest(testName, true, 'Price fetcher initialized successfully');
                return true;
            } else {
                console.log(`❌ ${testName} failed - Price fetcher not initialized`);
                this.recordTest(testName, false, 'Price fetcher not initialized');
                return false;
            }
        } catch (error) {
            console.log(`❌ ${testName} error - ${error.message}`);
            this.recordTest(testName, false, error.message);
            return false;
        }
    }

    async testNotificationSystem() {
        const testName = 'Notification System';
        console.log(`\n🧪 Testing: ${testName}`);
        
        try {
            // Test notification without actually sending
            const testData = {
                wallet: '0x1234567890123456789012345678901234567890',
                amount: 100,
                txHash: '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890'
            };
            
            // This should not throw an error
            await this.monitor.sendNotification('success', testData);
            
            console.log(`✅ ${testName} passed - Notification system working`);
            this.recordTest(testName, true, 'Notification system working');
            return true;
        } catch (error) {
            console.log(`❌ ${testName} failed - ${error.message}`);
            this.recordTest(testName, false, error.message);
            return false;
        }
    }

    async testConfiguration() {
        const testName = 'Configuration Validation';
        console.log(`\n🧪 Testing: ${testName}`);
        
        try {
            const config = {
                checkInterval: this.monitor.checkInterval,
                minSwapAmount: this.monitor.minSwapAmount,
                maxSwapAmount: this.monitor.maxSwapAmount,
                autoSwapEnabled: this.monitor.autoSwapEnabled,
                notificationEnabled: this.monitor.notificationEnabled,
                suprAddress: this.monitor.suprAddress,
                usdcAddress: this.monitor.usdcAddress,
                suprPrice: this.monitor.suprPrice
            };
            
            console.log('📋 Configuration:');
            console.log(`   • Check Interval: ${config.checkInterval}ms`);
            console.log(`   • Min Swap Amount: ${config.minSwapAmount} SUPR`);
            console.log(`   • Max Swap Amount: ${config.maxSwapAmount} SUPR`);
            console.log(`   • Auto Swap: ${config.autoSwapEnabled ? 'Enabled' : 'Disabled'}`);
            console.log(`   • Notifications: ${config.notificationEnabled ? 'Enabled' : 'Disabled'}`);
            console.log(`   • SUPR Address: ${config.suprAddress}`);
            console.log(`   • USDC Address: ${config.usdcAddress}`);
            console.log(`   • SUPR Price: $${config.suprPrice}`);
            
            console.log(`✅ ${testName} passed - Configuration loaded successfully`);
            this.recordTest(testName, true, 'Configuration loaded successfully');
            return true;
        } catch (error) {
            console.log(`❌ ${testName} failed - ${error.message}`);
            this.recordTest(testName, false, error.message);
            return false;
        }
    }

    async testWalletLoading() {
        const testName = 'Wallet Loading';
        console.log(`\n🧪 Testing: ${testName}`);
        
        try {
            const wallets = this.monitor.loadWallets();
            
            if (wallets.length > 0) {
                console.log(`✅ ${testName} passed - Loaded ${wallets.length} wallets`);
                this.recordTest(testName, true, `Loaded ${wallets.length} wallets`);
                return true;
            } else {
                console.log(`❌ ${testName} failed - No wallets loaded`);
                this.recordTest(testName, false, 'No wallets loaded');
                return false;
            }
        } catch (error) {
            console.log(`❌ ${testName} failed - ${error.message}`);
            this.recordTest(testName, false, error.message);
            return false;
        }
    }

    async testNetworkConnection() {
        const testName = 'Network Connection';
        console.log(`\n🧪 Testing: ${testName}`);
        
        try {
            const provider = await createProvider('SEED');
            const blockNumber = await provider.getBlockNumber();
            
            if (blockNumber > 0) {
                console.log(`✅ ${testName} passed - Connected to SEED network (Block: ${blockNumber})`);
                this.recordTest(testName, true, `Connected to SEED network (Block: ${blockNumber})`);
                return true;
            } else {
                console.log(`❌ ${testName} failed - Invalid block number`);
                this.recordTest(testName, false, 'Invalid block number');
                return false;
            }
        } catch (error) {
            console.log(`❌ ${testName} failed - ${error.message}`);
            this.recordTest(testName, false, error.message);
            return false;
        }
    }

    recordTest(testName, passed, message) {
        this.testResults.totalTests++;
        if (passed) {
            this.testResults.passedTests++;
        } else {
            this.testResults.failedTests++;
        }
        
        this.testResults.tests.push({
            name: testName,
            passed: passed,
            message: message,
            timestamp: new Date().toISOString()
        });
    }

    async runAllTests() {
        console.log('🚀 Starting Auto Swap Monitor Tests...\n');
        
        const tests = [
            () => this.testConfiguration(),
            () => this.testWalletLoading(),
            () => this.testNetworkConnection(),
            () => this.testSwapManager(),
            () => this.testDirectSwapManager(),
            () => this.testPriceFetcher(),
            () => this.testWalletBalanceCheck(),
            () => this.testNotificationSystem()
        ];
        
        for (const test of tests) {
            try {
                await test();
            } catch (error) {
                console.error(`❌ Test error: ${error.message}`);
            }
        }
        
        this.showResults();
    }

    showResults() {
        console.log('\n📊 Test Results:');
        console.log('═══════════════════════════════════════');
        console.log(`🧪 Total Tests: ${this.testResults.totalTests}`);
        console.log(`✅ Passed: ${this.testResults.passedTests}`);
        console.log(`❌ Failed: ${this.testResults.failedTests}`);
        
        const successRate = (this.testResults.passedTests / this.testResults.totalTests) * 100;
        console.log(`📈 Success Rate: ${successRate.toFixed(2)}%`);
        
        console.log('\n📋 Test Details:');
        this.testResults.tests.forEach((test, index) => {
            const status = test.passed ? '✅' : '❌';
            console.log(`${status} ${index + 1}. ${test.name}: ${test.message}`);
        });
        
        if (this.testResults.failedTests === 0) {
            console.log('\n🎉 All tests passed! Auto Swap Monitor is ready to use.');
        } else {
            console.log('\n⚠️ Some tests failed. Please check the configuration and try again.');
        }
    }
}

// Main execution
async function main() {
    const tester = new AutoSwapTester();
    
    // Initialize tester
    const initialized = await tester.initialize();
    if (!initialized) {
        console.log('❌ Failed to initialize tester');
        return;
    }
    
    // Run all tests
    await tester.runAllTests();
}

// Run if called directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = AutoSwapTester;
