const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');
const { createProvider } = require('./configs/chain');
const SwapManager = require('./utils/SwapManager');
const { DirectSwapManager } = require('./utils/DirectSwapManager');
const { PriceFetcher } = require('./utils/PriceFetcher');

// Load environment variables
require('dotenv').config({ path: '.env_auto_swap' });

class AutoSwapMonitor {
    constructor() {
        this.swapManager = null;
        this.directSwapManager = null;
        this.priceFetcher = null;
        this.isRunning = false;
        this.monitoringInterval = null;
        this.checkInterval = parseInt(process.env.CHECK_INTERVAL) || 30000; // 30 seconds default
        this.minSwapAmount = parseFloat(process.env.MIN_SWAP_AMOUNT) || 0.1;
        this.maxSwapAmount = parseFloat(process.env.MAX_SWAP_AMOUNT) || 1000000;
        this.autoSwapEnabled = process.env.AUTO_SWAP_ENABLED === 'true';
        this.notificationEnabled = process.env.NOTIFICATION_ENABLED === 'true';
        this.webhookUrl = process.env.WEBHOOK_URL || '';
        this.discordWebhook = process.env.DISCORD_WEBHOOK || '';
        this.telegramBotToken = process.env.TELEGRAM_BOT_TOKEN || '';
        this.telegramChatId = process.env.TELEGRAM_CHAT_ID || '';
        
        // Token addresses
        this.suprAddress = process.env.SUPR_ADDRESS || '0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B';
        this.usdcAddress = process.env.USDC_ADDRESS || '0xC316C8252B5F2176d0135Ebb0999E99296998F2e';
        this.suprPrice = parseFloat(process.env.SUPR_PRICE) || 434.46;
        
        // Statistics
        this.stats = {
            totalChecks: 0,
            totalSwaps: 0,
            successfulSwaps: 0,
            failedSwaps: 0,
            totalSwapped: 0,
            startTime: null,
            lastCheck: null,
            wallets: []
        };
    }

    async initialize() {
        try {
            console.log('🚀 Initializing Auto Swap Monitor...');
            
            // Initialize swap manager
            this.swapManager = new SwapManager();
            await this.swapManager.initialize();
            
            // Initialize direct swap manager
            this.directSwapManager = new DirectSwapManager();
            await this.directSwapManager.initialize();
            
            // Initialize price fetcher
            this.priceFetcher = new PriceFetcher();
            await this.priceFetcher.initialize();
            
            console.log('✅ Auto Swap Monitor initialized successfully!');
            return true;
        } catch (error) {
            console.error('❌ Failed to initialize Auto Swap Monitor:', error.message);
            return false;
        }
    }

    loadWallets() {
        try {
            const privateKeyFile = process.env.PRIVATE_KEY_FILE || 'privatekey.txt';
            if (fs.existsSync(privateKeyFile)) {
                const content = fs.readFileSync(privateKeyFile, 'utf8');
                const privateKeys = content.split('\n')
                    .map(line => line.trim())
                    .filter(line => line && line.startsWith('0x'));
                
                const wallets = privateKeys.map(privateKey => {
                    const wallet = new ethers.Wallet(privateKey);
                    return {
                        address: wallet.address,
                        privateKey: privateKey
                    };
                });
                
                console.log(`✅ Loaded ${wallets.length} wallets for monitoring`);
                return wallets;
            } else {
                console.log('❌ Private key file not found!');
                return [];
            }
        } catch (error) {
            console.error('❌ Error loading wallets:', error.message);
            return [];
        }
    }

    async checkWalletBalance(wallet) {
        try {
            const provider = await createProvider('SEED');
            const suprBalance = await this.swapManager.getTokenBalance(wallet.address, this.suprAddress);
            
            if (!suprBalance) {
                return { success: false, error: 'Failed to get SUPR balance' };
            }
            
            const balanceNum = parseFloat(suprBalance.formatted);
            
            return {
                success: true,
                balance: balanceNum,
                formatted: suprBalance.formatted,
                symbol: suprBalance.symbol,
                address: wallet.address
            };
        } catch (error) {
            console.error(`❌ Error checking balance for ${wallet.address}:`, error.message);
            return { success: false, error: error.message };
        }
    }

    async performAutoSwap(wallet, balance) {
        try {
            console.log(`🔄 Auto swapping ${balance} SUPR to USDC for ${wallet.address}`);
            
            // Calculate swap amount (use 95% of balance to leave some for gas)
            const swapAmount = balance * 0.95;
            
            if (swapAmount < this.minSwapAmount) {
                console.log(`⚠️ Swap amount ${swapAmount} is below minimum ${this.minSwapAmount}`);
                return { success: false, reason: 'Amount too small' };
            }
            
            // Perform swap
            const swapResult = await this.directSwapManager.swapSUPRToUSDC(
                wallet.privateKey,
                swapAmount
            );
            
            if (swapResult.success) {
                console.log(`✅ Auto swap successful! Hash: ${swapResult.hash}`);
                console.log(`💰 Swapped: ${swapResult.amountIn} SUPR → ${swapResult.amountOut} USDC`);
                
                // Update statistics
                this.stats.totalSwaps++;
                this.stats.successfulSwaps++;
                this.stats.totalSwapped += parseFloat(swapResult.amountIn);
                
                // Send notification
                await this.sendNotification('success', {
                    wallet: wallet.address,
                    amountIn: swapResult.amountIn,
                    amountOut: swapResult.amountOut,
                    txHash: swapResult.hash,
                    gasUsed: swapResult.gasUsed
                });
                
                return { success: true, result: swapResult };
            } else {
                console.log(`❌ Auto swap failed: ${swapResult.error}`);
                this.stats.failedSwaps++;
                
                // Send notification
                await this.sendNotification('error', {
                    wallet: wallet.address,
                    error: swapResult.error
                });
                
                return { success: false, reason: swapResult.error };
            }
        } catch (error) {
            console.error(`❌ Error performing auto swap for ${wallet.address}:`, error.message);
            this.stats.failedSwaps++;
            
            // Send notification
            await this.sendNotification('error', {
                wallet: wallet.address,
                error: error.message
            });
            
            return { success: false, reason: error.message };
        }
    }

    async sendNotification(type, data) {
        if (!this.notificationEnabled) return;
        
        try {
            const timestamp = new Date().toISOString();
            let message = '';
            
            if (type === 'success') {
                message = `🎉 Auto Swap Successful!\n` +
                         `Wallet: ${data.wallet}\n` +
                         `Swapped: ${data.amountIn} SUPR → ${data.amountOut} USDC\n` +
                         `TX Hash: ${data.txHash}\n` +
                         `Gas Used: ${data.gasUsed}\n` +
                         `Time: ${timestamp}`;
            } else if (type === 'error') {
                message = `❌ Auto Swap Failed!\n` +
                         `Wallet: ${data.wallet}\n` +
                         `Error: ${data.error}\n` +
                         `Time: ${timestamp}`;
            }
            
            // Send to Discord
            if (this.discordWebhook) {
                await this.sendDiscordNotification(message);
            }
            
            // Send to Telegram
            if (this.telegramBotToken && this.telegramChatId) {
                await this.sendTelegramNotification(message);
            }
            
            // Send to generic webhook
            if (this.webhookUrl) {
                await this.sendWebhookNotification(type, data, message);
            }
            
        } catch (error) {
            console.error('❌ Error sending notification:', error.message);
        }
    }

    async sendDiscordNotification(message) {
        try {
            const axios = require('axios');
            await axios.post(this.discordWebhook, {
                content: message
            });
            console.log('📤 Discord notification sent');
        } catch (error) {
            console.error('❌ Discord notification failed:', error.message);
        }
    }

    async sendTelegramNotification(message) {
        try {
            const axios = require('axios');
            const url = `https://api.telegram.org/bot${this.telegramBotToken}/sendMessage`;
            await axios.post(url, {
                chat_id: this.telegramChatId,
                text: message,
                parse_mode: 'HTML'
            });
            console.log('📤 Telegram notification sent');
        } catch (error) {
            console.error('❌ Telegram notification failed:', error.message);
        }
    }

    async sendWebhookNotification(type, data, message) {
        try {
            const axios = require('axios');
            await axios.post(this.webhookUrl, {
                type: type,
                data: data,
                message: message,
                timestamp: new Date().toISOString()
            });
            console.log('📤 Webhook notification sent');
        } catch (error) {
            console.error('❌ Webhook notification failed:', error.message);
        }
    }

    async monitorWallets() {
        try {
            console.log(`🔍 Checking ${this.stats.wallets.length} wallets for SUPR balance...`);
            
            this.stats.totalChecks++;
            this.stats.lastCheck = new Date();
            
            for (const wallet of this.stats.wallets) {
                try {
                    // Check balance
                    const balanceResult = await this.checkWalletBalance(wallet);
                    
                    if (balanceResult.success) {
                        const balance = balanceResult.balance;
                        console.log(`💰 ${wallet.address}: ${balance} SUPR`);
                        
                        // Check if balance is above minimum threshold
                        if (balance >= this.minSwapAmount) {
                            console.log(`🎯 SUPR detected! Balance: ${balance} SUPR`);
                            
                            if (this.autoSwapEnabled) {
                                // Perform auto swap
                                await this.performAutoSwap(wallet, balance);
                            } else {
                                console.log('⚠️ Auto swap is disabled, just monitoring...');
                                
                                // Send notification about detected balance
                                await this.sendNotification('detected', {
                                    wallet: wallet.address,
                                    balance: balance
                                });
                            }
                        }
                    } else {
                        console.log(`❌ Failed to check balance for ${wallet.address}: ${balanceResult.error}`);
                    }
                } catch (error) {
                    console.error(`❌ Error monitoring wallet ${wallet.address}:`, error.message);
                }
            }
            
            console.log(`✅ Monitoring cycle completed. Next check in ${this.checkInterval / 1000} seconds.`);
            
        } catch (error) {
            console.error('❌ Error in monitoring cycle:', error.message);
        }
    }

    async start() {
        try {
            console.log('🚀 Starting Auto Swap Monitor...');
            this.isRunning = true;
            this.stats.startTime = new Date();
            
            // Load wallets
            const wallets = this.loadWallets();
            if (wallets.length === 0) {
                console.log('❌ No wallets found!');
                return;
            }
            
            this.stats.wallets = wallets;
            console.log(`📊 Monitoring ${wallets.length} wallets`);
            console.log(`⏰ Check interval: ${this.checkInterval / 1000} seconds`);
            console.log(`🔄 Auto swap: ${this.autoSwapEnabled ? 'Enabled' : 'Disabled'}`);
            console.log(`📢 Notifications: ${this.notificationEnabled ? 'Enabled' : 'Disabled'}`);
            
            // Start monitoring loop
            this.monitoringInterval = setInterval(async () => {
                if (this.isRunning) {
                    await this.monitorWallets();
                }
            }, this.checkInterval);
            
            // Initial check
            await this.monitorWallets();
            
            console.log('✅ Auto Swap Monitor started successfully!');
            
        } catch (error) {
            console.error('❌ Failed to start Auto Swap Monitor:', error.message);
            this.isRunning = false;
        }
    }

    stop() {
        console.log('🛑 Stopping Auto Swap Monitor...');
        this.isRunning = false;
        
        if (this.monitoringInterval) {
            clearInterval(this.monitoringInterval);
            this.monitoringInterval = null;
        }
        
        this.showStats();
    }

    showStats() {
        const duration = this.stats.lastCheck - this.stats.startTime;
        const durationMinutes = Math.round(duration / 60000);
        
        console.log('\n📊 Auto Swap Monitor Statistics:');
        console.log(`⏱️ Duration: ${durationMinutes} minutes`);
        console.log(`🔍 Total Checks: ${this.stats.totalChecks}`);
        console.log(`🔄 Total Swaps: ${this.stats.totalSwaps}`);
        console.log(`✅ Successful Swaps: ${this.stats.successfulSwaps}`);
        console.log(`❌ Failed Swaps: ${this.stats.failedSwaps}`);
        console.log(`💰 Total Swapped: ${this.stats.totalSwapped.toFixed(2)} SUPR`);
        console.log(`👛 Monitored Wallets: ${this.stats.wallets.length}`);
        
        if (this.stats.totalSwaps > 0) {
            const successRate = (this.stats.successfulSwaps / this.stats.totalSwaps) * 100;
            console.log(`📈 Success Rate: ${successRate.toFixed(2)}%`);
        }
    }

    async showHelp() {
        console.log('\n🤖 Auto Swap Monitor - Help');
        console.log('═══════════════════════════════════════');
        console.log('📋 Configuration:');
        console.log(`   • Check Interval: ${this.checkInterval / 1000} seconds`);
        console.log(`   • Min Swap Amount: ${this.minSwapAmount} SUPR`);
        console.log(`   • Max Swap Amount: ${this.maxSwapAmount} SUPR`);
        console.log(`   • Auto Swap: ${this.autoSwapEnabled ? 'Enabled' : 'Disabled'}`);
        console.log(`   • Notifications: ${this.notificationEnabled ? 'Enabled' : 'Disabled'}`);
        console.log(`   • SUPR Address: ${this.suprAddress}`);
        console.log(`   • USDC Address: ${this.usdcAddress}`);
        console.log(`   • SUPR Price: $${this.suprPrice}`);
        console.log('\n🔄 Process:');
        console.log('   1. Monitor wallets for SUPR balance');
        console.log('   2. When SUPR is detected, auto swap to USDC');
        console.log('   3. Send notifications on success/failure');
        console.log('   4. Repeat monitoring cycle');
        console.log('\n⚡ Features:');
        console.log('   • Continuous monitoring');
        console.log('   • Auto swap on detection');
        console.log('   • Multiple notification channels');
        console.log('   • Statistics tracking');
        console.log('   • Error handling');
        console.log('   • Configurable thresholds');
    }
}

// Main execution
async function main() {
    const monitor = new AutoSwapMonitor();
    
    // Initialize monitor
    const initialized = await monitor.initialize();
    if (!initialized) {
        console.log('❌ Failed to initialize monitor');
        return;
    }
    
    // Show help
    await monitor.showHelp();
    
    // Handle process signals
    process.on('SIGINT', () => {
        console.log('\n🛑 Received SIGINT, stopping monitor...');
        monitor.stop();
        process.exit(0);
    });
    
    process.on('SIGTERM', () => {
        console.log('\n🛑 Received SIGTERM, stopping monitor...');
        monitor.stop();
        process.exit(0);
    });
    
    // Start monitoring
    await monitor.start();
}

// Run if called directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = AutoSwapMonitor;
