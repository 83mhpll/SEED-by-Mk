const fs = require('fs');

/**
 * 🎲 Universal Task Randomization System
 * Determines which wallets should perform which tasks to avoid bot patterns
 */
class TaskRandomizer {
    constructor() {
        this.exemptTasks = ['MegaETHFaucetClaimer']; // Tasks that all wallets must perform
    }

    /**
     * 🎲 Get number of tasks this wallet should perform
     * @param {string} walletAddress - Wallet address
     * @returns {number} - Number of tasks to perform (excluding faucet)
     */
    getTaskCountForWallet(walletAddress) {
        const minTx = parseInt(process.env.MIN_TX) || 0;
        const maxTx = parseInt(process.env.MAX_TX) || 3;
        
        // Use wallet address as seed for consistent randomization
        const hash = this.simpleHash(walletAddress);
        const random = hash % (maxTx - minTx + 1);
        const taskCount = minTx + random;
        
        console.log(`🎲 Wallet ${walletAddress.slice(0, 8)}... | Range: ${minTx}-${maxTx} | Selected: ${taskCount} tasks`);
        
        return taskCount;
    }

    /**
     * 🎯 Check if wallet should perform this specific task
     * @param {string} walletAddress - Wallet address
     * @param {string} taskName - Name of the task
     * @param {Array} availableTasks - All available non-faucet tasks
     * @returns {boolean} - Should perform task
     */
    shouldPerformTask(walletAddress, taskName, availableTasks = []) {
        // Always perform exempt tasks (like Faucet)
        if (this.exemptTasks.includes(taskName)) {
            return true;
        }

        // Get how many tasks this wallet should do
        const taskCount = this.getTaskCountForWallet(walletAddress);
        
        if (taskCount === 0) {
            console.log(`🎲 ${taskName} | Wallet ${walletAddress.slice(0, 8)}... | Tasks: 0 | Perform: ❌`);
            return false;
        }

        // Filter only non-faucet tasks
        const nonFaucetTasks = availableTasks.filter(task => !this.exemptTasks.includes(task));
        const taskIndex = nonFaucetTasks.indexOf(taskName);
        
        if (taskIndex === -1) {
            console.log(`🎲 ${taskName} | Wallet ${walletAddress.slice(0, 8)}... | Not found in task list | Perform: ❌`);
            return false;
        }

        // Use wallet address + task index for selection
        const combinedSeed = walletAddress + taskIndex.toString();
        const hash = this.simpleHash(combinedSeed);
        const selectedTasks = [];
        
        // Select which tasks to perform based on hash
        for (let i = 0; i < taskCount && i < nonFaucetTasks.length; i++) {
            const taskHash = this.simpleHash(walletAddress + i.toString());
            const selectedIndex = taskHash % nonFaucetTasks.length;
            if (!selectedTasks.includes(selectedIndex)) {
                selectedTasks.push(selectedIndex);
            }
        }
        
        const shouldPerform = selectedTasks.includes(taskIndex);
        console.log(`🎲 ${taskName} | Wallet ${walletAddress.slice(0, 8)}... | Tasks: ${taskCount} | Index: ${taskIndex} | Perform: ${shouldPerform ? '✅' : '❌'}`);
        
        return shouldPerform;
    }

    /**
     * 🎯 Get randomized task list for wallet
     * @param {string} walletAddress - Wallet address
     * @param {Array} availableTasks - List of available task names
     * @returns {Array} - Tasks this wallet should perform
     */
    getTasksForWallet(walletAddress, availableTasks) {
        const tasksToPerform = [];
        
        for (const taskName of availableTasks) {
            if (this.shouldPerformTask(walletAddress, taskName)) {
                tasksToPerform.push(taskName);
            }
        }
        
        return tasksToPerform;
    }

    /**
     * 🔢 Simple hash function for consistent randomization
     * @param {string} str - String to hash
     * @returns {number} - Hash value
     */
    simpleHash(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash);
    }

    /**
     * 📊 Generate randomization report
     * @param {Array} wallets - List of wallet addresses
     * @param {Array} tasks - List of task names
     * @returns {Object} - Randomization statistics
     */
    generateReport(wallets, tasks) {
        const report = {
            totalWallets: wallets.length,
            totalTasks: tasks.length,
            taskStats: {},
            walletStats: {},
            exemptTasks: this.exemptTasks
        };

        // Calculate stats per task
        for (const taskName of tasks) {
            const performingWallets = wallets.filter(wallet => 
                this.shouldPerformTask(wallet, taskName)
            ).length;
            
            report.taskStats[taskName] = {
                performingWallets,
                percentage: Math.round((performingWallets / wallets.length) * 100),
                isExempt: this.exemptTasks.includes(taskName)
            };
        }

        // Calculate stats per wallet
        for (const wallet of wallets) {
            const tasksForWallet = this.getTasksForWallet(wallet, tasks);
            report.walletStats[wallet] = {
                taskCount: tasksForWallet.length,
                tasks: tasksForWallet
            };
        }

        return report;
    }

    /**
     * 📈 Display randomization statistics
     * @param {Array} wallets - List of wallet addresses
     * @param {Array} tasks - List of task names
     */
    displayStats(wallets, tasks) {
        const report = this.generateReport(wallets, tasks);
        
        console.log('\n🎲 TASK RANDOMIZATION STATISTICS');
        console.log('═'.repeat(50));
        console.log(`👥 Total Wallets: ${report.totalWallets}`);
        console.log(`🎯 Total Tasks: ${report.totalTasks}`);
        console.log(`⚡ Exempt Tasks: ${report.exemptTasks.join(', ')}`);
        
        console.log('\n📊 Task Distribution:');
        for (const [taskName, stats] of Object.entries(report.taskStats)) {
            const emoji = stats.isExempt ? '⚡' : '🎲';
            console.log(`${emoji} ${taskName}: ${stats.performingWallets}/${report.totalWallets} wallets (${stats.percentage}%)`);
        }
        
        console.log('\n👛 Wallet Task Counts:');
        const taskCounts = Object.values(report.walletStats).map(w => w.taskCount);
        const minTasks = Math.min(...taskCounts);
        const maxTasks = Math.max(...taskCounts);
        const avgTasks = (taskCounts.reduce((a, b) => a + b, 0) / taskCounts.length).toFixed(1);
        
        console.log(`📈 Range: ${minTasks}-${maxTasks} tasks per wallet`);
        console.log(`📊 Average: ${avgTasks} tasks per wallet`);
        
        return report;
    }
}

module.exports = TaskRandomizer; 