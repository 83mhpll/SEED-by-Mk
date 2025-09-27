const { getRandomDelay, sleep } = require('../configs/config');

/**
 * Human-like Behavior Utils
 * เก็บ behaviors ที่เหมือนมนุษย์สำหรับใช้ในการทำ airdrop tasks
 */

class HumanBehavior {
    /**
     * Reading wallet information (เหมือนเข้าเว็บดู balance, portfolio)
     */
    static async readingWallet(walletIndex, action = "Reading wallet information") {
        const delay = getRandomDelay(2000, 5000);
        console.log(`📖 [Wallet ${walletIndex + 1}] ${action}... (${delay}ms)`);
        await sleep(delay);
    }

    /**
     * Thinking/Decision making (เหมือนคิดว่าจะทำอะไร, จำนวนเท่าไหร่)
     */
    static async thinking(walletIndex, action = "Thinking") {
        const delay = getRandomDelay(1000, 3000);
        console.log(`🤔 [Wallet ${walletIndex + 1}] ${action}... (${delay}ms)`);
        await sleep(delay);
    }

    /**
     * Reading terms/documentation (เหมือนอ่าน terms, approval details)
     */
    static async readingTerms(walletIndex, action = "Reading terms") {
        const delay = getRandomDelay(2000, 4000);
        console.log(`📝 [Wallet ${walletIndex + 1}] ${action}... (${delay}ms)`);
        await sleep(delay);
    }

    /**
     * Waiting for confirmation (เหมือนรอ transaction confirm)
     */
    static async waitingConfirmation(walletIndex, action = "Waiting for confirmation") {
        const delay = getRandomDelay(3000, 6000);
        console.log(`⏳ [Wallet ${walletIndex + 1}] ${action}... (${delay}ms)`);
        await sleep(delay);
    }

    /**
     * Preparing transaction (เหมือนกรอกข้อมูล, เช็ครายละเอียด)
     */
    static async preparingTransaction(walletIndex, action = "Preparing transaction") {
        const delay = getRandomDelay(3000, 7000);
        console.log(`💭 [Wallet ${walletIndex + 1}] ${action}... (${delay}ms)`);
        await sleep(delay);
    }

    /**
     * Retry delay (เหมือนคิดก่อนลองใหม่)
     */
    static async retryDelay(walletIndex, retryCount = 1) {
        const delay = getRandomDelay(2000, 4000);
        console.log(`⏱️ [Wallet ${walletIndex + 1}] Waiting ${delay}ms before retry...`);
        await sleep(delay);
    }

    /**
     * Between batch delay (เหมือนพักก่อนทำ batch ต่อไป)
     */
    static async batchDelay(action = "Brief pause between batches") {
        const delay = getRandomDelay(1000, 3000);
        console.log(`⏱️ ${action}... (${delay}ms)`);
        await sleep(delay);
    }

    /**
     * Wallet startup delay (เหมือนเปิด wallet ใหม่)
     */
    static async walletStartup(walletIndex, delay = null) {
        const actualDelay = delay || getRandomDelay(1000, 5000);
        console.log(`⏱️ [Wallet ${walletIndex + 1}] Waiting ${actualDelay}ms before start...`);
        await sleep(actualDelay);
    }

    /**
     * Custom human-like delay with message
     */
    static async customDelay(walletIndex, action, minMs = 1000, maxMs = 3000) {
        const delay = getRandomDelay(minMs, maxMs);
        console.log(`⏰ [Wallet ${walletIndex + 1}] ${action}... (${delay}ms)`);
        await sleep(delay);
    }

    /**
     * Random pause without wallet context
     */
    static async randomPause(action = "Random pause", minMs = 1000, maxMs = 3000) {
        const delay = getRandomDelay(minMs, maxMs);
        console.log(`⏸️ ${action}... (${delay}ms)`);
        await sleep(delay);
    }

    /**
     * Get delays for different activities (without executing)
     */
    static getDelays() {
        return {
            reading: () => getRandomDelay(2000, 5000),
            thinking: () => getRandomDelay(1000, 3000),
            readingTerms: () => getRandomDelay(2000, 4000),
            waitingConfirmation: () => getRandomDelay(3000, 6000),
            preparingTransaction: () => getRandomDelay(3000, 7000),
            retry: () => getRandomDelay(2000, 4000),
            batch: () => getRandomDelay(1000, 3000),
            walletStartup: () => getRandomDelay(1000, 5000)
        };
    }

    /**
     * Combined reading + thinking flow (common pattern)
     */
    static async readAndThink(walletIndex, readAction = "Reading information", thinkAction = "Processing") {
        await this.readingWallet(walletIndex, readAction);
        await this.thinking(walletIndex, thinkAction);
    }

    /**
     * Combined terms + approval flow
     */
    static async approvalFlow(walletIndex) {
        await this.readingTerms(walletIndex, "Reading approval terms");
        await this.waitingConfirmation(walletIndex, "Waiting for approval confirmation");
    }

    /**
     * Full preparation flow for complex operations
     */
    static async fullPreparation(walletIndex, operation = "operation") {
        await this.readingWallet(walletIndex, `Reading wallet for ${operation}`);
        await this.thinking(walletIndex, `Deciding ${operation} parameters`);
        await this.preparingTransaction(walletIndex, `Preparing ${operation} transaction`);
    }
}

module.exports = HumanBehavior;


