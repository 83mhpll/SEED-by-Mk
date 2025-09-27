const fs = require('fs');
const path = require('path');

class ModeSwitcher {
    constructor() {
        this.modes = {
            '1': {
                name: 'Original Bot (Multi-chain Bridge)',
                file: 'main.js',
                env: '.env',
                description: 'Multi-chain bridging (ETH ↔ BASE ↔ SEED ↔ ARB)'
            },
            '2': {
                name: 'SUPR → USDC → BASE Bridge (Flexible)',
                file: 'main_swap_arb.js',
                env: '.env_swap_arb',
                description: 'Swap SUPR to USDC, then bridge to BASE'
            },
            '3': {
                name: 'SUPR → USDC Swap Only (No Bridge)',
                file: 'main_swap_only.js',
                env: '.env_swap_only',
                description: 'Swap SUPR to USDC only (no bridge)'
            },
            '4': {
                name: '2M SUPR Fixed Mode',
                file: 'main_swap_2m_supr.js',
                env: '.env_2m_supr',
                description: 'Swap exactly 2M SUPR to USDC'
            }
        };
    }

    showModes() {
        console.log('\n🤖 Superseed Bot - Mode Selection');
        console.log('═══════════════════════════════════════');
        
        Object.entries(this.modes).forEach(([key, mode]) => {
            console.log(`\n${key}. ${mode.name}`);
            console.log(`   📁 File: ${mode.file}`);
            console.log(`   ⚙️  Env: ${mode.env}`);
            console.log(`   📋 Description: ${mode.description}`);
        });
        
        console.log('\n🔧 How to use:');
        console.log('   1. Run: node switch_mode.js');
        console.log('   2. Select mode (1-4)');
        console.log('   3. Bot will switch to selected mode');
        console.log('   4. Run: node [selected_file]');
    }

    async switchMode(modeKey) {
        const mode = this.modes[modeKey];
        if (!mode) {
            console.log('❌ Invalid mode selected!');
            return false;
        }

        try {
            console.log(`\n🔄 Switching to: ${mode.name}`);
            
            // Check if environment file exists
            if (!fs.existsSync(mode.env)) {
                console.log(`❌ Environment file ${mode.env} not found!`);
                return false;
            }
            
            // Check if main file exists
            if (!fs.existsSync(mode.file)) {
                console.log(`❌ Main file ${mode.file} not found!`);
                return false;
            }
            
            // Copy environment file to .env
            fs.copyFileSync(mode.env, '.env');
            console.log(`✅ Environment switched to ${mode.env}`);
            
            // Show next steps
            console.log(`\n🚀 Next steps:`);
            console.log(`   1. Setup wallets: echo "0x..." > privatekey.txt`);
            console.log(`   2. Test bot: node test_${mode.file.replace('main_', '').replace('.js', '')}.js`);
            console.log(`   3. Run bot: node ${mode.file}`);
            
            return true;
            
        } catch (error) {
            console.error(`❌ Error switching mode: ${error.message}`);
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
            const success = await this.switchMode(answer);
            
            if (success) {
                console.log('\n✅ Mode switched successfully!');
            } else {
                console.log('\n❌ Failed to switch mode!');
            }
            
            rl.close();
        });
    }
}

// Main execution
async function main() {
    const switcher = new ModeSwitcher();
    await switcher.run();
}

// Run if called directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = ModeSwitcher;
