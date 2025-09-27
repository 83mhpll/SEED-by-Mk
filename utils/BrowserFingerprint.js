const crypto = require('crypto');

/**
 * Browser Fingerprint Simulation
 * Generates realistic browser fingerprinting data to avoid detection
 */
class BrowserFingerprint {
    constructor() {
        this.fingerprintCache = new Map();
        
        // Realistic screen resolutions (most common)
        this.screenResolutions = [
            { width: 1920, height: 1080 }, // 22% market share
            { width: 1366, height: 768 },  // 20% market share
            { width: 1536, height: 864 },  // 7% market share
            { width: 1440, height: 900 },  // 6% market share
            { width: 1280, height: 720 },  // 5% market share
            { width: 2560, height: 1440 }, // 4% market share
            { width: 1600, height: 900 },  // 3% market share
            { width: 1024, height: 768 },  // 3% market share (older)
            { width: 1280, height: 800 },  // MacBook
            { width: 2880, height: 1800 }, // MacBook Pro Retina
        ];
        
        // Realistic timezones (global distribution)
        this.timezones = [
            'America/New_York',    // EST/EDT
            'America/Los_Angeles', // PST/PDT  
            'Europe/London',       // GMT/BST
            'Europe/Berlin',       // CET/CEST
            'Asia/Tokyo',          // JST
            'Asia/Shanghai',       // CST
            'Australia/Sydney',    // AEST/AEDT
            'America/Chicago',     // CST/CDT
            'Europe/Paris',        // CET/CEST
            'Asia/Seoul',          // KST
        ];
        
        // Language preferences
        this.languages = [
            'en-US,en;q=0.9',
            'en-GB,en;q=0.9',
            'zh-CN,zh;q=0.9,en;q=0.8',
            'ja-JP,ja;q=0.9,en;q=0.8',
            'ko-KR,ko;q=0.9,en;q=0.8',
            'de-DE,de;q=0.9,en;q=0.8',
            'fr-FR,fr;q=0.9,en;q=0.8',
            'es-ES,es;q=0.9,en;q=0.8',
        ];
        
        // WebGL vendors/renderers
        this.webglConfigs = [
            { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
            { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
            { vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon RX 6800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)' },
            { vendor: 'Mozilla', renderer: 'Mozilla -- Generic Renderer -- 4.0.0 NVIDIA 456.71' },
            { vendor: 'WebKit', renderer: 'Apple GPU' },
        ];
    }

    /**
     * Generate persistent fingerprint for wallet
     * @param {string} walletAddress - Wallet address
     * @returns {Object} Browser fingerprint data
     */
    getFingerprintForWallet(walletAddress) {
        if (this.fingerprintCache.has(walletAddress)) {
            return this.fingerprintCache.get(walletAddress);
        }

        const fingerprint = this.generateFingerprint(walletAddress);
        this.fingerprintCache.set(walletAddress, fingerprint);
        return fingerprint;
    }

    /**
     * Generate deterministic fingerprint based on wallet address
     */
    generateFingerprint(walletAddress) {
        // Use wallet address as seed for deterministic randomization
        const seed = this.hashString(walletAddress);
        const rng = this.createSeededRandom(seed);

        const resolution = this.screenResolutions[Math.floor(rng() * this.screenResolutions.length)];
        const timezone = this.timezones[Math.floor(rng() * this.timezones.length)];
        const language = this.languages[Math.floor(rng() * this.languages.length)];
        const webgl = this.webglConfigs[Math.floor(rng() * this.webglConfigs.length)];

        return {
            // Screen properties
            screenWidth: resolution.width,
            screenHeight: resolution.height,
            availWidth: resolution.width,
            availHeight: resolution.height - 40, // Taskbar space
            colorDepth: 24,
            pixelDepth: 24,
            
            // Browser properties
            timezone: timezone,
            timezoneOffset: this.getTimezoneOffset(timezone),
            language: language.split(',')[0],
            acceptLanguage: language,
            
            // Hardware properties
            hardwareConcurrency: [2, 4, 6, 8, 12, 16][Math.floor(rng() * 6)],
            deviceMemory: [4, 8, 16, 32][Math.floor(rng() * 4)],
            
            // WebGL properties
            webglVendor: webgl.vendor,
            webglRenderer: webgl.renderer,
            
            // Canvas fingerprint (simplified)
            canvasFingerprint: this.generateCanvasFingerprint(walletAddress),
            
            // Platform
            platform: this.determinePlatform(resolution, webgl),
            
            // Additional headers
            doNotTrack: Math.random() > 0.7 ? '1' : null,
            cookieEnabled: true,
            javaEnabled: false,
        };
    }

    /**
     * Create seeded random number generator
     */
    createSeededRandom(seed) {
        return () => {
            seed = (seed * 9301 + 49297) % 233280;
            return seed / 233280;
        };
    }

    /**
     * Hash string to number for seeding
     */
    hashString(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash);
    }

    /**
     * Generate realistic canvas fingerprint
     */
    generateCanvasFingerprint(walletAddress) {
        const hash = crypto.createHash('md5').update(walletAddress).digest('hex');
        return hash.substring(0, 16); // Simplified canvas fingerprint
    }

    /**
     * Determine platform based on resolution and WebGL
     */
    determinePlatform(resolution, webgl) {
        if (webgl.renderer.includes('Apple')) return 'MacIntel';
        if (resolution.width >= 2560) return 'Win32'; // High-res typically Windows
        if (webgl.vendor.includes('ANGLE')) return 'Win32';
        return ['Win32', 'Linux x86_64'][Math.floor(Math.random() * 2)];
    }

    /**
     * Get timezone offset for given timezone
     */
    getTimezoneOffset(timezone) {
        const offsets = {
            'America/New_York': -300,
            'America/Los_Angeles': -480,
            'Europe/London': 0,
            'Europe/Berlin': 60,
            'Asia/Tokyo': 540,
            'Asia/Shanghai': 480,
            'Australia/Sydney': 600,
            'America/Chicago': -360,
            'Europe/Paris': 60,
            'Asia/Seoul': 540,
        };
        return offsets[timezone] || 0;
    }

    /**
     * Get HTTP headers based on fingerprint
     */
    getHeadersForFingerprint(fingerprint, userAgent) {
        const headers = {
            'User-Agent': userAgent,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            'Accept-Language': fingerprint.acceptLanguage,
            'Accept-Encoding': 'gzip, deflate, br',
            'Cache-Control': 'max-age=0',
            'Sec-Fetch-Dest': 'document',
            'Sec-Fetch-Mode': 'navigate',
            'Sec-Fetch-Site': 'none',
            'Sec-Fetch-User': '?1',
            'Upgrade-Insecure-Requests': '1',
        };

        if (fingerprint.doNotTrack) {
            headers['DNT'] = fingerprint.doNotTrack;
        }

        return headers;
    }

    /**
     * Generate realistic viewport size based on screen resolution
     */
    getViewportSize(fingerprint) {
        // Viewport is typically smaller than screen resolution
        const viewportWidth = fingerprint.screenWidth - Math.floor(Math.random() * 100 + 50);
        const viewportHeight = fingerprint.screenHeight - Math.floor(Math.random() * 150 + 100);
        
        return {
            width: Math.max(viewportWidth, 800), // Minimum realistic viewport
            height: Math.max(viewportHeight, 600)
        };
    }
}

// Create singleton instance
module.exports = BrowserFingerprint; 