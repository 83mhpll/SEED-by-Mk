const fs = require('fs');
const path = require('path');

class QuickStart {
    constructor() {
        this.modes = {
            '1': { name: 'SUPR → USDC Swap Only (Fastest)', file: 'main_swap_only.js', env: '.env_swap_only' },
            '2': { name: 'SUPR → USDC → BASE Bridge', file: 'main_swap_arb.js', env: '.env_swap_arb' },
            '3': { name: '2M SUPR Fixed Mode', file: 'main_swap_2m_supr.js', env: '.env_2m_supr' },
            '4': { name: 'Original Bot (Multi-chain)', file: 'main.js', env: '.env' }
        };
    }

    showModes() {
        console.log('\n🚀 Superseed Bot - Quick Start');
        console.log('═══════════════════════════════════════');
        
        Object.entries(this.modes).forEach(([key, mode]) => {
            console.log(`\n${key}. ${mode.name}`);
            console.log(`   📁 File: ${mode.file}`);
            console.log(`   ⚙️  Env: ${mode.env}`);
        });
        
        console.log('\n🔧 Quick Start Steps:');
        console.log('   1. Select mode (1-4)');
        console.log('   2. Setup wallets');
        console.log('   3. Test bot');
        console.log('   4. Run bot');
    }

    async setupMode(modeKey) {
        const mode = this.modes[modeKey];
        if (!mode) {
            console.log('❌ Invalid mode selected!');
            return false;
        }

        try {
            console.log(`\n🔄 Setting up: ${mode.name}`);
            
            // Check if files exist
            if (!fs.existsSync(mode.env)) {
                console.log(`❌ Environment file ${mode.env} not found!`);
                return false;
            }
            
            if (!fs.existsSync(mode.file)) {
                console.log(`❌ Main file ${mode.file} not found!`);
                return false;
            }
            
            // Copy environment file
            fs.copyFileSync(mode.env, '.env');
            console.log(`✅ Environment set to ${mode.env}`);
            
            // Check if privatekey.txt exists
            if (!fs.existsSync('privatekey.txt')) {
                console.log('\n⚠️  privatekey.txt not found!');
                console.log('   Please create privatekey.txt with your private keys:');
                console.log('   echo "0x..." > privatekey.txt');
                return false;
            }
            
            console.log('✅ privatekey.txt found');
            
            // Show next steps
            console.log(`\n🚀 Setup complete! Next steps:`);
            console.log(`   1. Test bot: node test_${mode.file.replace('main_', '').replace('.js', '')}.js`);
            console.log(`   2. Run bot: node ${mode.file}`);
            
            return true;
            
        } catch (error) {
            console.error(`❌ Error setting up mode: ${error.message}`);
            return false;
        }
    }

    async run() {
        this.showModes();
        
        const readline = require('readline');
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
        
        rl.question('\n🎯 Select mode (1-4): ', async (answer) => {
            const success = await this.setupMode(answer);
            
            if (success) {
                console.log('\n✅ Quick start setup complete!');
                console.log('\n🔧 Available commands:');
                console.log('   • node switch_mode.js - Switch between modes');
                console.log('   • node configure_bot.js - Configure bot settings');
                console.log('   • node quick_start.js - Quick start setup');
            } else {
                console.log('\n❌ Quick start setup failed!');
            }
            
            rl.close();
        });
    }
}

// Main execution
async function main() {
    const quickStart = new QuickStart();
    await quickStart.run();
}

// Run if called directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = QuickStart;
