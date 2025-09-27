const axios = require('axios');
const chalk = require('chalk');

/**
 * 2captcha Solver for Cloudflare Turnstile
 */
class CaptchaSolver {
    constructor(apiKey) {
        this.apiKey = apiKey || process.env.TWOCAPTCHA_API_KEY;
        this.baseUrl = 'http://2captcha.com';
        
        if (!this.apiKey) {
            console.log(chalk.yellow('⚠️ 2captcha API key not configured'));
        }
    }

    /**
     * Extract sitekey from page
     * @param {object} page - Puppeteer page
     * @returns {string} Sitekey
     */
    async extractSitekey(page) {
        try {
            // Enable console logs from page
            page.on('console', msg => {
                if (msg.type() === 'log') {
                    console.log(chalk.gray(`[PAGE] ${msg.text()}`));
                }
            });
            
            // Wait for Turnstile to load
            console.log(chalk.yellow('⏳ Waiting for Turnstile to load...'));
            
            // Try to wait for Turnstile elements
            try {
                await page.waitForSelector('iframe[id^="cf-chl-widget"], iframe[src*="turnstile"], .cf-turnstile, [data-sitekey]', { 
                    timeout: 10000 
                });
                console.log(chalk.green('✅ Found Cloudflare challenge element'));
            } catch (e) {
                console.log(chalk.yellow('⚠️ Turnstile elements not found in 10s, continuing...'));
            }
            
            // Additional wait for dynamic loading
            await new Promise(resolve => setTimeout(resolve, 2000));
            
            const sitekey = await page.evaluate(() => {
                // Debug: Log what we find
                console.log('🔍 Searching for sitekey...');
                console.log('Page title:', document.title);
                console.log('Iframes found:', document.querySelectorAll('iframe').length);
                
                // Try multiple methods to find sitekey
                
                // Method 1: Look in Turnstile iframe src
                const iframes = document.querySelectorAll('iframe[src*="challenges.cloudflare.com"], iframe[id^="cf-chl-widget"]');
                console.log('Found iframes with Cloudflare:', iframes.length);
                
                for (const iframe of iframes) {
                    if (iframe.src) {
                        console.log('Checking iframe:', iframe.src);
                        const match = iframe.src.match(/sitekey=([^&]+)/);
                        if (match) {
                            console.log('Found sitekey in iframe:', match[1]);
                            return match[1];
                        }
                    }
                }
                
                // Method 2: Look for data-sitekey attribute
                const elements = document.querySelectorAll('[data-sitekey]');
                if (elements.length > 0) {
                    return elements[0].getAttribute('data-sitekey');
                }
                
                // Method 3: Look in script tags
                const scripts = Array.from(document.querySelectorAll('script'));
                for (const script of scripts) {
                    const content = script.textContent || script.innerHTML;
                    const match = content.match(/sitekey["']?\s*[:=]\s*["']([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})["']/i);
                    if (match) return match[1];
                }
                
                // Method 4: Look for Cloudflare Turnstile specific patterns
                const turnstileScript = document.querySelector('script[src*="turnstile"]');
                if (turnstileScript) {
                    const scriptContent = turnstileScript.textContent || '';
                    const match = scriptContent.match(/sitekey:\s*["']([^"']+)["']/);
                    if (match) return match[1];
                }
                
                // Method 5: Check window.turnstile object
                if (window.turnstile && window.turnstile.sitekey) {
                    console.log('Found sitekey in window.turnstile:', window.turnstile.sitekey);
                    return window.turnstile.sitekey;
                }
                
                // Method 6: Look in all scripts for sitekey pattern
                const allScripts = document.querySelectorAll('script');
                for (const script of allScripts) {
                    const content = script.textContent || '';
                    // Look for hex sitekey pattern
                    const hexMatch = content.match(/0x[0-9A-Fa-f]{16,}/);
                    if (hexMatch) {
                        console.log('Found hex sitekey in script:', hexMatch[0]);
                        return hexMatch[0];
                    }
                }
                
                return null;
            });
            
            if (sitekey) {
                console.log(chalk.green(`✅ Found sitekey: ${sitekey}`));
                return sitekey;
            }
            
            // If not found in page, try to get from environment or use default
            const envSitekey = process.env.CLOUDFLARE_KEY;
            if (envSitekey) {
                console.log(chalk.yellow(`⚠️ Sitekey not found in page, using from .env: ${envSitekey}`));
                return envSitekey;
            }
            
            console.log(chalk.yellow('⚠️ Sitekey not found in page, using default'));
            return '0x4AAAAAAADnPIDROrmt1Wwj'; // Common Cloudflare Turnstile sitekey
            
        } catch (error) {
            console.log(chalk.red(`❌ Error extracting sitekey: ${error.message}`));
            
            // Try environment variable
            const envSitekey = process.env.CLOUDFLARE_KEY;
            if (envSitekey) {
                console.log(chalk.yellow(`⚠️ Using sitekey from .env: ${envSitekey}`));
                return envSitekey;
            }
            
            return '0x4AAAAAAADnPIDROrmt1Wwj'; // Fallback
        }
    }

    /**
     * Solve Turnstile challenge using 2captcha
     * @param {string} sitekey - Turnstile sitekey
     * @param {string} pageUrl - Page URL
     * @returns {object} Solution with token
     */
    async solveTurnstile(sitekey, pageUrl) {
        if (!this.apiKey) {
            throw new Error('2captcha API key not configured');
        }
        
        console.log(chalk.blue('🔐 Sending Turnstile to 2captcha...'));
        console.log(chalk.gray(`Sitekey: ${sitekey}`));
        console.log(chalk.gray(`Page URL: ${pageUrl}`));
        
        // Clean sitekey (remove 0x prefix if present)
        const cleanSitekey = sitekey.startsWith('0x') ? sitekey : sitekey;
        
        try {
            // Step 1: Submit captcha
            const submitResponse = await axios.post(`${this.baseUrl}/in.php`, null, {
                params: {
                    key: this.apiKey,
                    method: 'turnstile',
                    sitekey: cleanSitekey,
                    pageurl: pageUrl,
                    json: 1
                }
            });
            
            if (submitResponse.data.status !== 1) {
                throw new Error(`2captcha submit error: ${submitResponse.data.error_text || submitResponse.data.request}`);
            }
            
            const taskId = submitResponse.data.request;
            console.log(chalk.blue(`📋 Task ID: ${taskId}`));
            
            // Step 2: Wait and get result
            console.log(chalk.yellow('⏳ Waiting for solution (this may take 10-30 seconds)...'));
            
            let attempts = 0;
            const maxAttempts = 30;
            
            while (attempts < maxAttempts) {
                await new Promise(resolve => setTimeout(resolve, 3000)); // Wait 3 seconds
                
                const resultResponse = await axios.get(`${this.baseUrl}/res.php`, {
                    params: {
                        key: this.apiKey,
                        action: 'get',
                        id: taskId,
                        json: 1
                    }
                });
                
                if (resultResponse.data.status === 1) {
                    console.log(chalk.green('✅ Turnstile solved!'));
                    return {
                        token: resultResponse.data.request,
                        taskId: taskId
                    };
                } else if (resultResponse.data.request === 'CAPCHA_NOT_READY') {
                    attempts++;
                    process.stdout.write('.');
                } else {
                    throw new Error(`2captcha error: ${resultResponse.data.error_text || resultResponse.data.request}`);
                }
            }
            
            throw new Error('Timeout waiting for captcha solution');
            
        } catch (error) {
            console.log(chalk.red(`❌ 2captcha error: ${error.message}`));
            throw error;
        }
    }

    /**
     * Inject Turnstile solution into page
     * @param {object} page - Puppeteer page
     * @param {string} token - Turnstile token
     */
    async injectTurnstileSolution(page, token) {
        console.log(chalk.blue('💉 Injecting Turnstile solution...'));
        
        await page.evaluate((token) => {
            // Method 1: Find and fill cf-turnstile-response input
            const responseInput = document.querySelector('input[name="cf-turnstile-response"]');
            if (responseInput) {
                responseInput.value = token;
                console.log('✅ Filled cf-turnstile-response input');
            }
            
            // Method 2: Find and submit form
            const form = document.querySelector('#challenge-form') || 
                       document.querySelector('form[action*="cdn-cgi"]') ||
                       document.querySelector('form');
            
            if (form) {
                // Create hidden input if not exists
                if (!responseInput) {
                    const hiddenInput = document.createElement('input');
                    hiddenInput.type = 'hidden';
                    hiddenInput.name = 'cf-turnstile-response';
                    hiddenInput.value = token;
                    form.appendChild(hiddenInput);
                }
                
                // Submit form
                console.log('📤 Submitting form...');
                form.submit();
            } else {
                console.log('⚠️ No form found to submit');
            }
        }, token);
        
        console.log(chalk.green('✅ Solution injected and form submitted'));
    }

    /**
     * Complete Turnstile solving process
     * @param {object} page - Puppeteer page
     * @param {string} pageUrl - Page URL
     */
    async solveTurnstileOnPage(page, pageUrl) {
        try {
            // Extract sitekey
            const sitekey = await this.extractSitekey(page);
            
            // Clean URL - remove Cloudflare challenge tokens
            const cleanUrl = pageUrl.split('&__cf_chl_rt_tk=')[0].split('?__cf_chl_rt_tk=')[0];
            console.log(chalk.blue(`🔗 Using clean URL: ${cleanUrl}`));
            
            // Solve with 2captcha
            const solution = await this.solveTurnstile(sitekey, cleanUrl);
            
            // Inject solution
            await this.injectTurnstileSolution(page, solution.token);
            
            // Wait for navigation
            console.log(chalk.yellow('⏳ Waiting for page to reload...'));
            await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 });
            
            return true;
            
        } catch (error) {
            console.log(chalk.red(`❌ Failed to solve Turnstile: ${error.message}`));
            return false;
        }
    }
}

module.exports = CaptchaSolver; 