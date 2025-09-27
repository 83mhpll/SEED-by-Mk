const fs = require('fs');
const path = require('path');

class BotConfigurator {
    constructor() {
        this.configs = {
            'swap_amount': {
                name: 'Swap Amount Settings',
                settings: {
                    '1': { name: 'Flexible (90% of balance)', key: 'USE_PERCENTAGE', value: 'true', extra: { 'SWAP_PERCENTAGE': '90' } },
                    '2': { name: 'Fixed Amount (1000 SUPR)', key: 'USE_PERCENTAGE', value: 'false', extra: { 'FIXED_SWAP_AMOUNT': '1000' } },
                    '3': { name: 'Range Amount (100-5000 SUPR)', key: 'USE_PERCENTAGE', value: 'false', extra: { 'MIN_SWAP_AMOUNT': '100', 'MAX_SWAP_AMOUNT': '5000' } }
                }
            },
            'timing': {
                name: 'Timing Settings',
                settings: {
                    '1': { name: 'No Delays (Maximum Speed)', key: 'COOLDOWN_SEED_MIN_MS', value: '0', extra: { 'COOLDOWN_SEED_MAX_MS': '0', 'BATCH_DELAY_MIN': '0', 'BATCH_DELAY_MAX': '0' } },
                    '2': { name: 'Fast (5-10 min cooldown)', key: 'COOLDOWN_SEED_MIN_MS', value: '300000', extra: { 'COOLDOWN_SEED_MAX_MS': '600000', 'BATCH_DELAY_MIN': '10000', 'BATCH_DELAY_MAX': '20000' } },
                    '3': { name: 'Realistic (30-60 min cooldown)', key: 'COOLDOWN_SEED_MIN_MS', value: '1800000', extra: { 'COOLDOWN_SEED_MAX_MS': '3600000', 'BATCH_DELAY_MIN': '30000', 'BATCH_DELAY_MAX': '60000' } }
                }
            },
            'loops': {
                name: 'Loop Settings',
                settings: {
                    '1': { name: '10 Loops (Auto-stop)', key: 'LOOP', value: '10', extra: { 'AUTO_STOP': 'true' } },
                    '2': { name: '50 Loops (Auto-stop)', key: 'LOOP', value: '50', extra: { 'AUTO_STOP': 'true' } },
                    '3': { name: 'Unlimited Loops (Manual stop)', key: 'LOOP', value: '999999', extra: { 'AUTO_STOP': 'false' } }
                }
            },
            'gas': {
                name: 'Gas Settings',
                settings: {
                    '1': { name: 'Low Gas (Cheap)', key: 'SEED_BUFFER', value: '0.0001', extra: { 'AUTO_SIGN_MAX_GAS_PRICE': '5' } },
                    '2': { name: 'Medium Gas (Balanced)', key: 'SEED_BUFFER', value: '0.0003', extra: { 'AUTO_SIGN_MAX_GAS_PRICE': '10' } },
                    '3': { name: 'High Gas (Fast)', key: 'SEED_BUFFER', value: '0.0005', extra: { 'AUTO_SIGN_MAX_GAS_PRICE': '20' } }
                }
            }
        };
    }

    showConfigs() {
        console.log('\n🔧 Bot Configuration Guide');
        console.log('═══════════════════════════════════════');
        
        Object.entries(this.configs).forEach(([key, config]) => {
            console.log(`\n${key}. ${config.name}`);
            Object.entries(config.settings).forEach(([subKey, setting]) => {
                console.log(`   ${subKey}. ${setting.name}`);
            });
        });
        
        console.log('\n🔧 How to use:');
        console.log('   1. Run: node configure_bot.js');
        console.log('   2. Select configuration type');
        console.log('   3. Select specific setting');
        console.log('   4. Configuration will be applied');
    }

    async configureBot(configType, settingKey) {
        const config = this.configs[configType];
        if (!config) {
            console.log('❌ Invalid configuration type!');
            return false;
        }

        const setting = config.settings[settingKey];
        if (!setting) {
            console.log('❌ Invalid setting!');
            return false;
        }

        try {
            console.log(`\n🔄 Applying: ${setting.name}`);
            
            // Check if .env exists
            if (!fs.existsSync('.env')) {
                console.log('❌ .env file not found! Please switch mode first.');
                return false;
            }
            
            // Read current .env
            let envContent = fs.readFileSync('.env', 'utf8');
            
            // Update main setting
            const mainRegex = new RegExp(`^${setting.key}=.*$`, 'm');
            if (mainRegex.test(envContent)) {
                envContent = envContent.replace(mainRegex, `${setting.key}=${setting.value}`);
            } else {
                envContent += `\n${setting.key}=${setting.value}`;
            }
            
            // Update extra settings
            if (setting.extra) {
                Object.entries(setting.extra).forEach(([key, value]) => {
                    const extraRegex = new RegExp(`^${key}=.*$`, 'm');
                    if (extraRegex.test(envContent)) {
                        envContent = envContent.replace(extraRegex, `${key}=${value}`);
                    } else {
                        envContent += `\n${key}=${value}`;
                    }
                });
            }
            
            // Write updated .env
            fs.writeFileSync('.env', envContent);
            console.log(`✅ Configuration applied: ${setting.name}`);
            
            return true;
            
        } catch (error) {
            console.error(`❌ Error applying configuration: ${error.message}`);
            return false;
        }
    }

    async run() {
        this.showConfigs();
        
        const readline = require('readline');
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
        
        rl.question('\n🎯 Select configuration type (1-4): ', async (configType) => {
            const config = this.configs[configType];
            if (!config) {
                console.log('❌ Invalid configuration type!');
                rl.close();
                return;
            }
            
            console.log(`\n${config.name}:`);
            Object.entries(config.settings).forEach(([key, setting]) => {
                console.log(`   ${key}. ${setting.name}`);
            });
            
            rl.question('\n🎯 Select setting: ', async (settingKey) => {
                const success = await this.configureBot(configType, settingKey);
                
                if (success) {
                    console.log('\n✅ Configuration applied successfully!');
                } else {
                    console.log('\n❌ Failed to apply configuration!');
                }
                
                rl.close();
            });
        });
    }
}

// Main execution
async function main() {
    const configurator = new BotConfigurator();
    await configurator.run();
}

// Run if called directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = BotConfigurator;
