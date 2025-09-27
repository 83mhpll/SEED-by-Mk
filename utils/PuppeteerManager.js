const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const path = require('path');
const chalk = require('chalk');
const proxyChain = require('proxy-chain');
const CaptchaSolver = require('./CaptchaSolver');

// Use stealth plugin
puppeteer.use(StealthPlugin());

class PuppeteerManager {
    constructor() {
        this.browsers = new Map();
        this.contexts = new Map();
        this.config = {
            headless: false,
            timeout: 30000,
            userDataDir: path.join(process.cwd(), 'browser-profiles'),
        };
        
        // Initialize captcha solver with 2captcha key from .env
        this.captchaSolver = new CaptchaSolver(process.env['2C_CAPTCHA_KEY']);
        
        console.log(chalk.blue('🤖 PuppeteerManager initialized'));
    }

    /**
     * Format proxy for Puppeteer browser launch args
     * @param {object} proxy - Proxy object from ProxyManager
     * @returns {string} Formatted proxy string for browser args
     */
    formatProxyForPuppeteer(proxy) {
        if (!proxy) return null;
        
        if (proxy.protocol === 'socks5') {
            // For SOCKS5, use socks5://host:port format
            return `socks5://${proxy.host}:${proxy.port}`;
        } else {
            // For HTTPS proxies, use http://host:port format in proxy flag
            return `http://${proxy.host}:${proxy.port}`;
        }
    }

    /**
     * Launch browser with proxy configuration
     * @param {object} proxy - Proxy object from ProxyManager
     * @param {object} options - Additional browser options
     * @returns {object} Browser instance
     */
    async launchBrowser(proxy, options = {}) {
        let anonymizedProxy = null;
        
        try {
            const launchOptions = {
                headless: false, // Force headless false to see what's happening
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-blink-features=AutomationControlled',
                    '--disable-features=IsolateOrigins,site-per-process',
                    '--disable-site-isolation-trials',
                    '--disable-web-security',
                    '--disable-features=VizDisplayCompositor',
                    '--window-size=1366,768',
                    '--start-maximized',
                    '--disable-background-timer-throttling',
                    '--disable-backgrounding-occluded-windows',
                    '--disable-renderer-backgrounding',
                    '--disable-features=TranslateUI',
                    '--disable-ipc-flooding-protection',
                    '--password-store=basic',
                    '--use-mock-keychain',
                    '--force-color-profile=srgb',
                    '--lang=en-US',
                    '--disable-plugins-discovery',
                    '--disable-extensions',
                    '--disable-default-apps',
                    '--disable-translate',
                    '--disable-sync'
                ],
                ignoreDefaultArgs: ['--enable-automation'],
                defaultViewport: null // Use full window
            };

            // Handle proxy with authentication using proxy-chain
            if (proxy && proxy.auth) {
                const proxyUrl = proxy.protocol === 'socks5' 
                    ? `socks5://${proxy.auth}@${proxy.host}:${proxy.port}`
                    : `http://${proxy.auth}@${proxy.host}:${proxy.port}`;
                
                console.log(`🔐 Creating anonymized proxy for authentication...`);
                anonymizedProxy = await proxyChain.anonymizeProxy(proxyUrl);
                console.log(`✅ Anonymized proxy created: ${anonymizedProxy}`);
                
                launchOptions.args.push(`--proxy-server=${anonymizedProxy}`);
            } else if (proxy) {
                // No auth needed
                const proxyFlag = this.formatProxyForPuppeteer(proxy);
                launchOptions.args.push(`--proxy-server=${proxyFlag}`);
            }

            console.log(`🚀 Launching browser with proxy: ${proxy ? `${proxy.host}:${proxy.port}` : 'none'}`);
            
            const browser = await puppeteer.launch(launchOptions);
            
            // Create a new page
            const page = await browser.newPage();
            
            // Set user agent and headers
            await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
            
            // Stealth mode - hide automation indicators
            await page.evaluateOnNewDocument(() => {
                // Override navigator.webdriver
                Object.defineProperty(navigator, 'webdriver', {
                    get: () => undefined
                });
                
                // Override chrome runtime
                window.chrome = {
                    runtime: {},
                    loadTimes: function() {},
                    csi: function() {},
                    app: {}
                };
                
                // Override permissions
                const originalQuery = window.navigator.permissions.query;
                window.navigator.permissions.query = (parameters) => (
                    parameters.name === 'notifications' ?
                        Promise.resolve({ state: Notification.permission }) :
                        originalQuery(parameters)
                );
                
                // Override plugins
                Object.defineProperty(navigator, 'plugins', {
                    get: () => [1, 2, 3, 4, 5]
                });
                
                // Override languages
                Object.defineProperty(navigator, 'languages', {
                    get: () => ['en-US', 'en']
                });
                
                // Add window.chrome.webstore
                if (!window.chrome) window.chrome = {};
                if (!window.chrome.webstore) {
                    window.chrome.webstore = {
                        onInstallStageChanged: {},
                        onDownloadProgress: {},
                        install: () => {}
                    };
                }
                
                // Override Notification
                const originalNotification = window.Notification;
                window.Notification = function(title, options) {
                    return new originalNotification(title, options);
                };
                window.Notification.permission = 'default';
                window.Notification.requestPermission = () => Promise.resolve('default');
                
                // Remove automation-related properties
                delete navigator.__proto__.webdriver;
            });
            
            await page.setExtraHTTPHeaders({
                'Accept-Language': 'en-US,en;q=0.9',
                'Accept-Encoding': 'gzip, deflate, br',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8',
                'Cache-Control': 'no-cache',
                'Pragma': 'no-cache',
                'Sec-Fetch-Dest': 'document',
                'Sec-Fetch-Mode': 'navigate',
                'Sec-Fetch-Site': 'none',
                'Sec-Fetch-User': '?1',
                'Upgrade-Insecure-Requests': '1'
            });

            // Set proxy authentication if available (not needed with proxy-chain)
            // proxy-chain handles authentication automatically

            return { browser, page, anonymizedProxy };
            
        } catch (error) {
            // Clean up anonymized proxy on error
            if (anonymizedProxy) {
                await proxyChain.closeAnonymizedProxy(anonymizedProxy, true);
            }
            
            // Catch tunnel connection errors and throw proxy_bad
            if (this.isTunnelError(error)) {
                console.log(`❌ Tunnel connection failed: ${error.message}`);
                throw new Error('proxy_bad');
            }
            
            console.error(`❌ Browser launch failed: ${error.message}`);
            throw error;
        }
    }

    /**
     * Check if error is related to proxy tunnel connection
     * @param {Error} error - Error object
     * @returns {boolean} True if it's a tunnel-related error
     */
    isTunnelError(error) {
        const errorMessage = error.message.toLowerCase();
        const tunnelErrors = [
            'err_tunnel_connection_failed',
            'err_socks_connection_failed',
            'econnreset',
            'econnrefused',
            'proxy connection failed',
            'tunnel connection failed',
            'socks connection failed',
            'proxy authentication required',
            'proxy server connection failed'
        ];
        
        return tunnelErrors.some(err => errorMessage.includes(err));
    }

    /**
     * Create a new page with error handling
     * @param {object} browser - Browser instance
     * @returns {object} Page instance
     */
    async createPage(browser) {
        try {
            const page = await browser.newPage();

            // Set up error handlers for proxy issues
            page.on('requestfailed', (request) => {
                const failure = request.failure();
                if (failure && this.isTunnelError(new Error(failure.errorText))) {
                    console.log(`❌ Request failed with tunnel error: ${failure.errorText}`);
                    throw new Error('proxy_bad');
                }
            });

            // Set page timeouts
            page.setDefaultTimeout(this.config.timeout);
            page.setDefaultNavigationTimeout(this.config.timeout);
            
            return page;
            
        } catch (error) {
            if (this.isTunnelError(error)) {
                throw new Error('proxy_bad');
            }
            throw error;
        }
    }

    /**
     * Navigate to URL with error handling
     * @param {object} page - Page instance
     * @param {string} url - URL to navigate to
     * @param {object} options - Navigation options
     * @returns {object} Response object
     */
    async navigateToUrl(page, url, options = {}) {
        try {
            console.log(`🌐 Navigating to: ${url}`);

            const response = await page.goto(url, {
                waitUntil: 'networkidle2',  // รอให้ network idle (โหลดเสร็จ)
                timeout: this.config.timeout,
                ...options
            });
            
            if (!response) {
                throw new Error('No response received');
            }
            
            const status = response.status();
            if (status >= 400) {
                console.log(`⚠️ HTTP ${status} received - checking if it's Cloudflare challenge...`);
                // Don't throw error immediately for 403, let waitForCloudflareChallenge handle it
                if (status !== 403) {
                    throw new Error(`HTTP ${status} error`);
                }
            }
            
            return response;
                    
        } catch (error) {
            if (this.isTunnelError(error)) {
                throw new Error('proxy_bad');
            }
            
            // Handle timeout as potential proxy issue
            if (error.message.includes('Timeout') || error.message.includes('timeout')) {
                console.log(`⏰ Navigation timeout, possibly proxy issue`);
                throw new Error('proxy_bad');
            }
            
            throw error;
        }
    }

    /**
     * Wait for Cloudflare challenge and check for cf_clearance cookie
     * @param {object} page - Page instance
     * @param {number} maxWaitTime - Maximum wait time in milliseconds
     * @returns {boolean} True if cf_clearance cookie is found
     */
    async waitForCloudflareChallenge(page, maxWaitTime = 45000) {
        try {
            console.log(`⏳ Waiting for Cloudflare challenge (max ${maxWaitTime/1000}s)...`);
            
            const startTime = Date.now();
            let lastTitle = '';
            
            while (Date.now() - startTime < maxWaitTime) {
                // Check current page state
                const title = await page.title().catch(() => '');
                const url = page.url();
                const content = await page.content().catch(() => '');
                
                // Log title changes
                if (title !== lastTitle) {
                    console.log(`📄 Page title: "${title}"`);
                    lastTitle = title;
                }
                
                // Check for cf_clearance cookie
                const cookies = await page.cookies();
                const cfClearance = cookies.find(cookie => cookie.name === 'cf_clearance');
                
                if (cfClearance) {
                    console.log(`✅ Cloudflare challenge passed - cf_clearance found`);
                    return true;
                }

                // Check if we're on the target page (not Cloudflare)
                if (!title.includes('Just a moment') && 
                    !title.includes('Checking your browser') &&
                    !title.includes('Verifying you are human') &&
                    !url.includes('cdn-cgi') &&
                    !content.includes('cf-spinner')) {
                    console.log(`✅ Successfully loaded page - not on Cloudflare challenge`);
                    return true;
                }
                
                // Wait a bit for page to fully render
                await new Promise(resolve => setTimeout(resolve, 3000));
                
                // Log current page state
                const pageInfo = await page.evaluate(() => {
                    return {
                        title: document.title,
                        iframeCount: document.querySelectorAll('iframe').length,
                        cfIframes: document.querySelectorAll('iframe[id^="cf-chl-widget"]').length,
                        hasChallenge: !!document.querySelector('.challenge-form') || !!document.querySelector('#challenge-form'),
                        bodyText: document.body ? document.body.innerText.substring(0, 200) : ''
                    };
                });
                
                console.log(chalk.gray(`📄 Page state: ${JSON.stringify(pageInfo, null, 2)}`));
                
                // Check for Turnstile iframe or challenge form
                const hasChallenge = await page.evaluate(() => {
                    // Check for Turnstile elements
                    const checks = [
                        !!document.querySelector('iframe[src*="challenges.cloudflare.com/turnstile"]'),
                        !!document.querySelector('#challenge-form'),
                        !!document.querySelector('[data-ray]'),
                        !!document.querySelector('.cf-turnstile'),
                        !!document.querySelector('[data-sitekey]'),
                        // Check if page content has Cloudflare indicators
                        document.body && document.body.textContent.includes('Verify you are human'),
                        document.title && document.title.includes('Just a moment'),
                        // Check for Cloudflare scripts
                        !!document.querySelector('script[src*="challenges.cloudflare.com"]'),
                        !!document.querySelector('script[src*="turnstile"]')
                    ];
                    
                    return checks.some(check => check);
                }).catch(() => false);
                
                if (hasChallenge) {
                    console.log(`🎯 Cloudflare challenge detected`);
                    
                    // Take screenshot for debugging
                    try {
                        await page.screenshot({ path: 'cloudflare-challenge.png' });
                        console.log(`📸 Screenshot saved: cloudflare-challenge.png`);
                    } catch (e) {
                        // Ignore screenshot errors
                    }
                    
                    // Check if we have 2captcha API key
                    if (this.captchaSolver.apiKey) {
                        console.log(`🤖 Attempting to solve with 2captcha...`);
                        console.log(`🔑 API Key available: ${this.captchaSolver.apiKey.substring(0, 8)}...`);
                        
                        // Wait for Cloudflare to fully load Turnstile
                        console.log(`⏳ Waiting for Turnstile to initialize...`);
                        await new Promise(resolve => setTimeout(resolve, 5000));
                        
                        try {
                            const solved = await this.captchaSolver.solveTurnstileOnPage(page, url);
                            
                            if (solved) {
                                console.log(`✅ Challenge solved automatically!`);
                                // Wait a bit for page to stabilize
                                await new Promise(resolve => setTimeout(resolve, 3000));
                            } else {
                                throw new Error('Failed to solve automatically');
                            }
                            
                        } catch (autoSolveError) {
                            console.log(`⚠️ Auto-solve failed: ${autoSolveError.message}`);
                            console.log(`⏳ Please solve the challenge manually in the browser window...`);
                            
                            // Fall back to manual solving
                            try {
                                await Promise.race([
                                    // Wait for navigation away from challenge page
                                    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 120000 }),
                                    // Or wait for cf_clearance cookie
                                    page.waitForFunction(() => {
                                        const cookies = document.cookie.split(';');
                                        return cookies.some(cookie => cookie.trim().startsWith('cf_clearance='));
                                    }, { timeout: 120000 })
                                ]);
                                
                                console.log(`✅ Challenge solved manually!`);
                                
                            } catch (manualError) {
                                console.log(`⚠️ Manual solve timeout - continuing anyway`);
                            }
                        }
                    } else {
                        console.log(`⏳ No 2captcha API key - please solve manually...`);
                        console.log(`💡 Set TWOCAPTCHA_API_KEY in .env for automatic solving`);
                        
                        // Wait for manual solving
                        try {
                            await Promise.race([
                                // Wait for navigation away from challenge page
                                page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 120000 }),
                                // Or wait for cf_clearance cookie
                                page.waitForFunction(() => {
                                    const cookies = document.cookie.split(';');
                                    return cookies.some(cookie => cookie.trim().startsWith('cf_clearance='));
                                }, { timeout: 120000 })
                            ]);
                            
                            console.log(`✅ Challenge solved manually!`);
                            
                        } catch (manualError) {
                            console.log(`⚠️ Manual solve timeout - continuing anyway`);
                        }
                    }
                    
                    // Wait a bit for page to stabilize
                    await new Promise(resolve => setTimeout(resolve, 3000));
                }
                
                // Wait before checking again
                await new Promise(resolve => setTimeout(resolve, 1000));
            }

            // If we get here, check one more time if we're on the target page
            const finalTitle = await page.title().catch(() => '');
            const finalUrl = page.url();
            
            if (!finalTitle.includes('Just a moment') && !finalUrl.includes('cdn-cgi')) {
                console.log(`✅ Page loaded successfully after timeout`);
                return true;
            }
            
            console.log(`❌ Cloudflare challenge timeout - giving up`);
            throw new Error('proxy_bad');
            
        } catch (error) {
            if (error.message === 'proxy_bad') {
                throw error;
            }
            
            console.log(`❌ Error waiting for Cloudflare challenge: ${error.message}`);
            throw new Error('proxy_bad');
        }
    }

    /**
     * Close browser and cleanup
     * @param {object} browser - Browser instance to close
     */
    async closeBrowser(browser) {
        try {
            if (browser) {
                // Get all pages and close them first
                const pages = await browser.pages();
                for (const page of pages) {
                    try {
                        await page.close();
                    } catch (e) {
                        // Ignore errors when closing pages
                    }
                }
                
                await browser.close();
                console.log(`🔒 Browser closed`);
            }
        } catch (error) {
            console.log(`⚠️ Error closing browser: ${error.message}`);
        }
    }

    /**
     * Get browser configuration
     * @returns {object} Current browser configuration
     */
    getConfig() {
        return { ...this.config };
    }

    /**
     * Update browser configuration
     * @param {object} newConfig - New configuration options
     */
    updateConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
        console.log(`⚙️ Browser configuration updated`);
    }

    /**
     * Navigate with Cloudflare bypass
     * @param {string} walletAddress - Wallet address for tracking
     * @param {string} url - URL to navigate to
     * @param {object} options - Options including proxy
     * @returns {object} Page and response
     */
    async navigateWithCloudflareBypass(walletAddress, url, options = {}) {
        let browser = null;
        let page = null;
        let anonymizedProxy = null;
        
        try {
            // Launch browser with proxy
            const { browser: newBrowser, page: newPage, anonymizedProxy: newAnonymizedProxy } = await this.launchBrowser(options.proxy, {
                headless: false // Show browser for Cloudflare challenges
            });
            
            browser = newBrowser;
            page = newPage;
            anonymizedProxy = newAnonymizedProxy;
            
            // Store page reference and proxy info
            this.pages = this.pages || new Map();
            this.pages.set(walletAddress, page);
            this.anonymizedProxies = this.anonymizedProxies || new Map();
            if (anonymizedProxy) {
                this.anonymizedProxies.set(walletAddress, anonymizedProxy);
            }
            
            // Navigate to URL
            const response = await this.navigateToUrl(page, url);
            
            // Wait for Cloudflare challenge if needed
            await this.waitForCloudflareChallenge(page);
            
            return { page, response };
            
        } catch (error) {
            // Clean up on error
            if (browser) {
                await this.closeBrowser(browser);
            }
            if (anonymizedProxy) {
                await proxyChain.closeAnonymizedProxy(anonymizedProxy, true);
            }
            
            throw error;
        }
    }

    /**
     * Get cookies from page
     * @param {string} walletAddress - Wallet address
     * @param {string} url - URL to get cookies for
     * @returns {array} Cookies array
     */
    async getCookies(walletAddress, url) {
        const page = this.pages && this.pages.get(walletAddress);
        if (!page) {
            return [];
        }
        
        try {
            return await page.cookies(url);
        } catch (error) {
            console.log(`⚠️ Error getting cookies: ${error.message}`);
            return [];
        }
    }

    /**
     * Human-like delay
     * @param {number} min - Minimum delay in ms
     * @param {number} max - Maximum delay in ms
     */
    async humanDelay(min, max) {
        const delay = Math.floor(Math.random() * (max - min + 1)) + min;
        await new Promise(resolve => setTimeout(resolve, delay));
    }
}

module.exports = PuppeteerManager;  