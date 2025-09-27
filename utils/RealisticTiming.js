/**
 * Realistic Timing Patterns
 * Advanced human behavior simulation with context-aware timing
 */
class RealisticTiming {
    constructor() {
        this.sessionStartTime = Date.now();
        this.userAttentionLevel = 1.0; // 1.0 = fully focused, 0.5 = distracted
        this.fatigueLevel = 0.0; // 0.0 = fresh, 1.0 = tired
        this.lastInteractionTime = Date.now();
        
        // Circadian rhythm adjustments (based on time of day)
        this.circadianFactors = {
            morning: 1.0,   // 6-11 AM - alert
            midday: 1.1,    // 11-2 PM - slightly slower (post-lunch)
            afternoon: 0.9, // 2-6 PM - focused
            evening: 1.2,   // 6-10 PM - tired
            night: 1.5      // 10 PM-6 AM - very slow
        };
    }

    /**
     * Get current circadian factor based on time
     */
    getCurrentCircadianFactor() {
        const hour = new Date().getHours();
        
        if (hour >= 6 && hour < 11) return this.circadianFactors.morning;
        if (hour >= 11 && hour < 14) return this.circadianFactors.midday;
        if (hour >= 14 && hour < 18) return this.circadianFactors.afternoon;
        if (hour >= 18 && hour < 22) return this.circadianFactors.evening;
        return this.circadianFactors.night;
    }

    /**
     * Update fatigue level based on session duration
     */
    updateFatigueLevel() {
        const sessionDuration = Date.now() - this.sessionStartTime;
        const hoursElapsed = sessionDuration / (1000 * 60 * 60);
        
        // Fatigue increases logarithmically
        this.fatigueLevel = Math.min(1.0, Math.log(hoursElapsed + 1) * 0.3);
    }

    /**
     * Update attention level based on recent activity
     */
    updateAttentionLevel() {
        const timeSinceLastInteraction = Date.now() - this.lastInteractionTime;
        const minutesIdle = timeSinceLastInteraction / (1000 * 60);
        
        if (minutesIdle > 5) {
            // Attention decreases with idle time
            this.userAttentionLevel = Math.max(0.3, 1.0 - (minutesIdle - 5) * 0.1);
        } else {
            // Attention increases with activity
            this.userAttentionLevel = Math.min(1.0, this.userAttentionLevel + 0.05);
        }
    }

    /**
     * Simulate network latency based on proxy quality and location
     */
    getNetworkLatency(proxyQuality = 'good') {
        const baseLatency = {
            excellent: 50,   // Direct connection or premium proxy
            good: 150,       // Good proxy
            average: 300,    // Average proxy
            poor: 600        // Poor proxy
        };
        
        const base = baseLatency[proxyQuality] || baseLatency.average;
        const variance = base * 0.3; // 30% variance
        
        return base + (Math.random() - 0.5) * variance;
    }

    /**
     * Get realistic typing speed (characters per minute)
     */
    getTypingSpeed() {
        // Average typing speeds: 40 WPM (slow) to 70 WPM (fast)
        // Convert to characters per minute (5 chars per word average)
        const baseSpeed = 200 + Math.random() * 150; // 200-350 CPM
        
        const attentionFactor = this.userAttentionLevel;
        const fatigueFactor = 1.0 - this.fatigueLevel * 0.3;
        const circadianFactor = 1.0 / this.getCurrentCircadianFactor();
        
        return baseSpeed * attentionFactor * fatigueFactor * circadianFactor;
    }

    /**
     * Simulate realistic form filling delays
     */
    async formFillingDelay(fieldType, valueLength = 10) {
        const cpm = this.getTypingSpeed();
        const baseTypingTime = (valueLength / cpm) * 60 * 1000; // Convert to milliseconds
        
        // Add thinking delays based on field type
        const thinkingDelays = {
            address: 2000,      // Need to copy/paste address
            amount: 3000,       // Need to think about amount
            password: 1000,     // Quick entry
            email: 1500,        // Standard thinking
            general: 500        // General input
        };
        
        const thinkingTime = thinkingDelays[fieldType] || thinkingDelays.general;
        const totalTime = baseTypingTime + thinkingTime;
        
        console.log(`⌨️ Form filling delay: ${Math.round(totalTime)}ms (${fieldType})`);
        await this.sleep(totalTime);
        
        this.lastInteractionTime = Date.now();
    }

    /**
     * Simulate reading delay based on content length and complexity
     */
    async readingDelay(contentLength, complexity = 'normal') {
        // Average reading speeds: 200-300 WPM
        const wordsPerMinute = 200 + Math.random() * 100;
        const words = contentLength / 5; // Assume 5 characters per word
        
        const complexityFactors = {
            simple: 0.7,    // Simple text, quick scan
            normal: 1.0,    // Normal reading
            complex: 1.5,   // Technical content, slow reading
            legal: 2.0      // Legal/terms, very slow reading
        };
        
        const baseReadingTime = (words / wordsPerMinute) * 60 * 1000;
        const complexityFactor = complexityFactors[complexity] || 1.0;
        
        const attentionFactor = this.userAttentionLevel;
        const fatigueFactor = 1.0 + this.fatigueLevel * 0.5; // Tired = read slower
        
        const totalTime = baseReadingTime * complexityFactor * fatigueFactor / attentionFactor;
        
        console.log(`📖 Reading delay: ${Math.round(totalTime)}ms (${complexity})`);
        await this.sleep(totalTime);
        
        this.lastInteractionTime = Date.now();
    }

    /**
     * Simulate decision-making delay based on complexity
     */
    async decisionDelay(complexity = 'simple', riskLevel = 'low') {
        const baseDelays = {
            simple: 1000,   // Yes/No decisions
            medium: 3000,   // Amount selection
            complex: 8000,  // Multiple options
            critical: 15000 // High-stakes decisions
        };
        
        const riskFactors = {
            low: 1.0,       // Low risk, quick decision
            medium: 1.5,    // Medium risk, more thinking
            high: 2.5,      // High risk, careful consideration
            critical: 4.0   // Critical decision, very careful
        };
        
        const baseTime = baseDelays[complexity] || baseDelays.medium;
        const riskFactor = riskFactors[riskLevel] || 1.0;
        
        const personalityFactor = 0.7 + Math.random() * 0.6; // Individual variation
        const fatigueFactor = 1.0 + this.fatigueLevel; // Tired = slower decisions
        const attentionFactor = this.userAttentionLevel;
        
        const totalTime = baseTime * riskFactor * personalityFactor * fatigueFactor / attentionFactor;
        
        console.log(`🤔 Decision delay: ${Math.round(totalTime)}ms (${complexity}/${riskLevel})`);
        await this.sleep(totalTime);
        
        this.lastInteractionTime = Date.now();
    }

    /**
     * Simulate page loading perception delay
     */
    async pageLoadingDelay(contentSize = 'medium') {
        const networkLatency = this.getNetworkLatency();
        
        const contentSizes = {
            small: 500,     // Simple API response
            medium: 1500,   // Normal page
            large: 3000,    // Heavy page with images
            huge: 8000      // Very heavy page
        };
        
        const baseTime = contentSizes[contentSize] || contentSizes.medium;
        const totalTime = networkLatency + baseTime;
        
        console.log(`⏳ Page loading delay: ${Math.round(totalTime)}ms (${contentSize})`);
        await this.sleep(totalTime);
        
        this.lastInteractionTime = Date.now();
    }

    /**
     * Simulate transaction confirmation anxiety
     */
    async transactionAnxietyDelay(transactionValue = 'medium') {
        const anxietyFactors = {
            micro: 0.5,     // Very small amounts
            small: 1.0,     // Small amounts
            medium: 2.0,    // Medium amounts
            large: 4.0,     // Large amounts
            huge: 8.0       // Very large amounts
        };
        
        const baseAnxietyTime = 5000; // 5 seconds base anxiety
        const anxietyFactor = anxietyFactors[transactionValue] || 1.0;
        const personalAnxiety = 0.5 + Math.random(); // Individual anxiety level
        
        const totalTime = baseAnxietyTime * anxietyFactor * personalAnxiety;
        
        console.log(`😰 Transaction anxiety: ${Math.round(totalTime)}ms (${transactionValue})`);
        await this.sleep(totalTime);
        
        this.lastInteractionTime = Date.now();
    }

    /**
     * Simulate realistic mouse movement time
     */
    async mouseMovementDelay(distance = 'medium') {
        // Fitts' Law: T = a + b * log2(D/W + 1)
        // Where T = time, D = distance, W = width of target
        
        const distances = {
            near: 100,      // Same area of screen
            medium: 400,    // Across screen
            far: 800        // Corner to corner
        };
        
        const pixelDistance = distances[distance] || distances.medium;
        const targetWidth = 50; // Assume 50px target width
        
        // Fitts' Law constants (typical values)
        const a = 50;   // Start/stop time (ms)
        const b = 150;  // Movement time coefficient
        
        const fittsTime = a + b * Math.log2(pixelDistance / targetWidth + 1);
        
        // Add human variability
        const humanVariance = 0.8 + Math.random() * 0.4; // 80-120% variance
        const totalTime = fittsTime * humanVariance;
        
        console.log(`🖱️ Mouse movement: ${Math.round(totalTime)}ms (${distance})`);
        await this.sleep(Math.max(50, totalTime)); // Minimum 50ms
        
        this.lastInteractionTime = Date.now();
    }

    /**
     * Simulate scroll reading pattern
     */
    async scrollReadingDelay(contentHeight = 1000) {
        // Simulate realistic scrolling and reading
        const scrollSections = Math.ceil(contentHeight / 600); // 600px per scroll
        
        for (let i = 0; i < scrollSections; i++) {
            // Reading delay for this section
            await this.readingDelay(300, 'normal'); // 300 chars per section
            
            // Scroll delay (mouse wheel or drag)
            await this.sleep(200 + Math.random() * 300);
            
            // Occasional pause to think/process
            if (Math.random() < 0.3) {
                await this.sleep(1000 + Math.random() * 2000);
            }
        }
        
        this.lastInteractionTime = Date.now();
    }

    /**
     * Sleep with realistic variance
     */
    async sleep(baseTime) {
        // Update user state
        this.updateFatigueLevel();
        this.updateAttentionLevel();
        
        // Add circadian rhythm effect
        const circadianFactor = this.getCurrentCircadianFactor();
        const adjustedTime = baseTime * circadianFactor;
        
        // Add small random variance (±10%)
        const variance = adjustedTime * 0.1;
        const finalTime = adjustedTime + (Math.random() - 0.5) * variance;
        
        return new Promise(resolve => setTimeout(resolve, Math.max(0, finalTime)));
    }

    /**
     * Reset session (call when starting new session)
     */
    resetSession() {
        this.sessionStartTime = Date.now();
        this.userAttentionLevel = 1.0;
        this.fatigueLevel = 0.0;
        this.lastInteractionTime = Date.now();
        console.log(`🔄 Realistic timing session reset`);
    }

    /**
     * Get current user state
     */
    getUserState() {
        this.updateFatigueLevel();
        this.updateAttentionLevel();
        
        return {
            attention: this.userAttentionLevel,
            fatigue: this.fatigueLevel,
            circadianFactor: this.getCurrentCircadianFactor(),
            sessionDuration: Date.now() - this.sessionStartTime,
            timeSinceLastInteraction: Date.now() - this.lastInteractionTime
        };
    }
}

// Create singleton instance
const realisticTiming = new RealisticTiming();

module.exports = {
    RealisticTiming,
    realisticTiming
}; 