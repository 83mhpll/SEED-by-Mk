require('dotenv').config();
const fs = require('fs');
const path = require('path');
const readline = require('readline');

/**
 * PROJECT NAME Bot - JOBJAB AIRDROP HUNTER
 * Universal Framework Template for Bot Projects
 */

class ProjectBot {
    constructor() {
        this.rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
        
        this.testWallets = [];
        this.productionWallets = [];
        this.currentMode = null;
        this.currentWallets = [];
        
        // Load wallets on startup
        this.loadWallets();
    }

    /**
     * Load wallets from files
     */
    loadWallets() {
        try {
            // Load test wallets
            if (fs.existsSync('testwallet.txt')) {
                const testContent = fs.readFileSync('testwallet.txt', 'utf8');
                this.testWallets = testContent.split('\n')
                    .map(line => line.trim())
                    .filter(line => line && line.startsWith('0x'));
                console.log(`✅ Loaded ${this.testWallets.length} test wallets`);
            } else {
                console.log('⚠️ testwallet.txt not found');
            }

            // Load production wallets
            if (fs.existsSync('privatekey.txt')) {
                const prodContent = fs.readFileSync('privatekey.txt', 'utf8');
                this.productionWallets = prodContent.split('\n')
                    .map(line => line.trim())
                    .filter(line => line && line.startsWith('0x'));
                console.log(`✅ Loaded ${this.productionWallets.length} production wallets`);
            } else {
                console.log('⚠️ privatekey.txt not found');
            }
        } catch (error) {
            console.log(`❌ Error loading wallets: ${error.message}`);
        }
    }

    /**
     * Load available tasks from interact directory
     */
    loadAvailableTasks() {
        const interactDir = path.join(__dirname, 'interact');
        const tasks = [];
        
        try {
            if (fs.existsSync(interactDir)) {
                const files = fs.readdirSync(interactDir);
                for (const file of files) {
                    if (file.endsWith('.js') && file !== 'index.js') {
                        const taskName = file.replace('.js', '');
                        tasks.push({
                            name: taskName,
                            file: file,
                            path: path.join(interactDir, file)
                        });
                    }
                }
            }
        } catch (error) {
            console.log(`❌ Error loading tasks: ${error.message}`);
        }
        
        return tasks;
    }

    /**
     * Prompt user for input
     */
    prompt(question) {
        return new Promise((resolve) => {
            this.rl.question(question, (answer) => {
                resolve(answer.trim());
            });
        });
    }

    /**
     * Display project banner
     */
    displayBanner() {
        console.clear();
        console.log('🎯 PROJECT NAME BOT - JOBJAB AIRDROP HUNTER');
        console.log('📱 Telegram: https://t.me/jobjab_airdrop_hunter');
        console.log('═══════════════════════════════════════');
    }

    /**
     * Display header with subtitle
     */
    displayHeader(subtitle = 'Main Menu') {
        console.clear();
        console.log(`🎯 PROJECT NAME BOT - ${subtitle}`);
        console.log('📱 Telegram: https://t.me/jobjab_airdrop_hunter');
        console.log('═══════════════════════════════════════\n');
    }

    /**
     * Display main menu for mode selection
     */
    async showModeSelection() {
        while (true) {
            this.displayHeader('Mode Selection');
            
            console.log('🎯 Select Bot Mode:');
            console.log('─'.repeat(50));
            console.log(`1. 🧪 TEST Mode (${this.testWallets.length} wallets from testwallet.txt)`);
            console.log(`2. 🏭 PRODUCTION Mode (${this.productionWallets.length} wallets from privatekey.txt)`);
            console.log('3. 📊 Wallet Statistics');
            console.log('4. ⚙️ Settings');
            console.log('5. ❌ Exit');
            console.log('─'.repeat(50));
            
            const choice = await this.prompt('Enter your choice (1-5): ');
            
            switch (choice) {
                case '1':
                    if (this.testWallets.length === 0) {
                        console.log('❌ No test wallets found in testwallet.txt');
                        await this.prompt('Press Enter to continue...');
                        continue;
                    }
                    this.currentMode = 'TEST';
                    this.currentWallets = this.testWallets;
                    await this.showTaskMenu();
                    break;
                    
                case '2':
                    if (this.productionWallets.length === 0) {
                        console.log('❌ No production wallets found in privatekey.txt');
                        await this.prompt('Press Enter to continue...');
                        continue;
                    }
                    this.currentMode = 'PRODUCTION';
                    this.currentWallets = this.productionWallets;
                    await this.showTaskMenu();
                    break;
                    
                case '3':
                    await this.showWalletStats();
                    break;
                    
                case '4':
                    await this.showSettings();
                    break;
                    
                case '5':
                    this.displayGoodbye();
                    this.cleanup();
                    return;
                    
                default:
                    console.log('❌ Invalid choice. Please try again.');
                    await this.prompt('Press Enter to continue...');
                    break;
            }
        }
    }

    /**
     * Display task menu
     */
    async showTaskMenu() {
        while (true) {
            const modeIcon = this.currentMode === 'TEST' ? '🧪' : '🏭';
            this.displayHeader(`${modeIcon} ${this.currentMode} Mode`);
            
            console.log(`${modeIcon} Current Mode: ${this.currentMode}`);
            console.log(`👛 Loaded Wallets: ${this.currentWallets.length}`);
            console.log('─'.repeat(50));
            
            // Load available tasks
            const availableTasks = this.loadAvailableTasks();
            
            console.log('🎯 Available Tasks:');
            console.log('─'.repeat(30));
            
            if (availableTasks.length === 0) {
                console.log('📝 No tasks available yet');
                console.log('💡 Tasks will be created in the interact/ directory');
                console.log('🔧 Each task will use the Universal Framework from utils/');
            } else {
                availableTasks.forEach((task, index) => {
                    console.log(`${index + 1}. 🎯 ${task.name}`);
                });
            }
            console.log('─'.repeat(50));
            
            const choice = await this.prompt('Enter your choice (ESC to return): ');
            
            // Handle ESC or empty input to return to mode selection
            if (choice === '' || choice.toLowerCase() === 'esc' || choice === '27') {
                return; // Return to mode selection
            }
            
            // Handle task execution
            if (availableTasks.length > 0) {
                const taskIndex = parseInt(choice) - 1;
                if (taskIndex >= 0 && taskIndex < availableTasks.length) {
                    await this.executeTask(availableTasks[taskIndex]);
                    continue; // Return to task menu after execution
                }
            }
            
            // Invalid choice
            console.log('❌ Invalid choice. Please try again.');
            await this.prompt('Press Enter to continue...');
            continue;
        }
    }

    /**
     * Execute a specific task
     */
    async executeTask(task) {
        this.displayHeader(`Executing: ${task.name}`);
        
        console.log(`🎯 Task: ${task.name}`);
        console.log(`📁 File: ${task.file}`);
        console.log(`${this.currentMode === 'TEST' ? '🧪' : '🏭'} Mode: ${this.currentMode}`);
        console.log(`👛 Wallets: ${this.currentWallets.length}`);
        console.log('─'.repeat(50));
        
        try {
            console.log('🔄 Loading task module...');
            const TaskClass = require(task.path);
            
            console.log('🎯 Initializing task...');
            const taskInstance = new TaskClass(
                this.currentWallets, 
                'mainnet', // selectNetwork 
                'all' // selectPrivateKey
            );
            
            console.log('🚀 Starting task execution...');
            await taskInstance.run();
            
        } catch (error) {
            console.log(`❌ Error executing task: ${error.message}`);
            console.log('💡 Make sure the task file exports a valid class extending BaseManager');
        }
        
        await this.prompt('\nPress Enter to return to task menu...');
    }

    /**
     * Show wallet statistics
     */
    async showWalletStats() {
        this.displayHeader('Wallet Statistics');
        
        console.log('📊 Wallet Statistics:');
        console.log('─'.repeat(50));
        console.log(`🧪 Test Wallets: ${this.testWallets.length}`);
        console.log(`🏭 Production Wallets: ${this.productionWallets.length}`);
        console.log(`📁 Total Wallets: ${this.testWallets.length + this.productionWallets.length}`);
        console.log('─'.repeat(50));
        
        if (this.testWallets.length > 0) {
            console.log('\n🧪 Test Wallets Preview:');
            console.log('─'.repeat(30));
            this.testWallets.slice(0, 5).forEach((wallet, index) => {
                console.log(`${index + 1}. ${wallet.slice(0, 10)}...${wallet.slice(-8)}`);
            });
            if (this.testWallets.length > 5) {
                console.log(`... and ${this.testWallets.length - 5} more`);
            }
        }
        
        if (this.productionWallets.length > 0) {
            console.log('\n🏭 Production Wallets Preview:');
            console.log('─'.repeat(30));
            this.productionWallets.slice(0, 5).forEach((wallet, index) => {
                console.log(`${index + 1}. ${wallet.slice(0, 10)}...${wallet.slice(-8)}`);
            });
            if (this.productionWallets.length > 5) {
                console.log(`... and ${this.productionWallets.length - 5} more`);
            }
        }
        
        await this.prompt('\nPress Enter to return to main menu...');
        return await this.showModeSelection();
    }

    /**
     * Show settings menu
     */
    async showSettings() {
        this.displayHeader('Settings');
        
        console.log('⚙️ Bot Settings:');
        console.log('─'.repeat(30));
        console.log('1. 🌐 Network Configuration');
        console.log('2. 🔧 Task Configuration');
        console.log('3. 📁 File Paths');
        console.log('4. 🔙 Back to Main Menu');
        console.log('─'.repeat(30));
        
        const choice = await this.prompt('Enter your choice (1-4): ');
        
        switch (choice) {
            case '1':
                await this.showNetworkSettings();
                break;
            case '2':
                await this.showTaskSettings();
                break;
            case '3':
                await this.showFileSettings();
                break;
            case '4':
                return;
            default:
                console.log('❌ Invalid choice.');
                await this.prompt('Press Enter to continue...');
                break;
        }
        
        await this.showSettings(); // Return to settings menu
    }

    /**
     * Show network settings
     */
    async showNetworkSettings() {
        this.displayHeader('Network Settings');
        
        console.log('🌐 Network Configuration:');
        console.log('─'.repeat(40));
        console.log(`🔗 RPC URL: ${process.env.RPC_URL || 'Not set'}`);
        console.log(`🌍 Network Name: ${process.env.NETWORK_NAME || 'Not set'}`);
        console.log(`🔍 Explorer URL: ${process.env.EXPLORER_URL || 'Not set'}`);
        console.log(`🆔 Chain ID: ${process.env.CHAIN_ID || 'Not set'}`);
        console.log('─'.repeat(40));
        
        await this.prompt('\nPress Enter to return to settings...');
    }

    /**
     * Show task settings
     */
    async showTaskSettings() {
        this.displayHeader('Task Settings');
        
        console.log('🔧 Task Configuration:');
        console.log('─'.repeat(40));
        console.log(`🧵 Thread Size: ${process.env.THREAD_SIZE || '5'}`);
        console.log(`⏱️ Min Delay: ${process.env.WALLET_DELAY_MIN || '1000'}ms`);
        console.log(`⏱️ Max Delay: ${process.env.WALLET_DELAY_MAX || '5000'}ms`);
        console.log(`🎲 Min TX: ${process.env.MIN_TX || '0'}`);
        console.log(`🎲 Max TX: ${process.env.MAX_TX || '3'}`);
        console.log('─'.repeat(40));
        
        await this.prompt('\nPress Enter to return to settings...');
    }

    /**
     * Show file settings
     */
    async showFileSettings() {
        this.displayHeader('File Settings');
        
        console.log('📁 File Paths:');
        console.log('─'.repeat(40));
        console.log(`🧪 Test Wallets: testwallet.txt (${this.testWallets.length} wallets)`);
        console.log(`🏭 Prod Wallets: privatekey.txt (${this.productionWallets.length} wallets)`);
        console.log(`🌐 Proxies: proxy.txt`);
        console.log(`👤 User Agents: userAgents.json`);
        console.log('─'.repeat(40));
        
        await this.prompt('\nPress Enter to return to settings...');
    }

    /**
     * Display goodbye message
     */
    displayGoodbye() {
        console.log('\n🎯 Thank you for using PROJECT NAME BOT!');
        console.log('📱 Join us: https://t.me/jobjab_airdrop_hunter');
        console.log('🚀 Happy farming! 🚀\n');
    }

    /**
     * Display interrupted message
     */
    displayInterrupted() {
        console.log('\n\n⏹️ Application interrupted by user');
        console.log('🎯 PROJECT NAME BOT - Goodbye! 👋');
        console.log('📱 Telegram: https://t.me/jobjab_airdrop_hunter');
    }

    /**
     * Cleanup and close readline interface
     */
    cleanup() {
        this.rl.close();
        process.exit(0);
    }

    /**
     * Handle Ctrl+C gracefully
     */
    setupSignalHandlers() {
        process.on('SIGINT', () => {
            console.log('\n');
            this.displayInterrupted();
            this.cleanup();
        });
        
        process.on('SIGTERM', () => {
            console.log('\n');
            this.displayInterrupted();
            this.cleanup();
        });
    }

    /**
     * Start the bot
     */
    async start() {
        try {
            // Setup signal handlers
            this.setupSignalHandlers();
            
            // Display welcome banner
            this.displayBanner();
            await this.prompt('✨ Press Enter to continue to main menu... ');
            
            // Show mode selection
            await this.showModeSelection();
            
        } catch (error) {
            console.error('❌ Fatal error:', error);
            this.displayInterrupted();
            this.cleanup();
        }
    }
}

/**
 * Main execution
 */
async function main() {
    const bot = new ProjectBot();
    await bot.start();
}

// Only run if this file is executed directly
if (require.main === module) {
    main().catch(error => {
        console.error('❌ Startup error:', error);
        process.exit(1);
    });
}

module.exports = ProjectBot;