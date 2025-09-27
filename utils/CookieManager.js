const fs = require('fs');
const path = require('path');
const chalk = require('chalk');

/**
 * Cookie Manager for Cloudflare Bypass
 * จัดการ cookies ที่ได้จาก manual browser
 */
class CookieManager {
    constructor() {
        this.cookiesDir = path.join(process.cwd(), 'cookies');
        this.ensureCookiesDir();
    }

    /**
     * สร้าง cookies directory
     */
    ensureCookiesDir() {
        if (!fs.existsSync(this.cookiesDir)) {
            fs.mkdirSync(this.cookiesDir, { recursive: true });
        }
    }

    /**
     * โหลด cookies จากไฟล์
     */
    loadCookies(domain = 'loyalty.campnetwork.xyz') {
        try {
            const cookieFile = path.join(this.cookiesDir, `${domain.replace(/\./g, '-')}-cookies.json`);
            
            if (!fs.existsSync(cookieFile)) {
                console.log(chalk.yellow(`⚠️ No cookies found for ${domain}`));
                return null;
            }

            const cookieData = JSON.parse(fs.readFileSync(cookieFile, 'utf8'));
            
            // Check if cookies are expired
            if (cookieData.expires && new Date(cookieData.expires) < new Date()) {
                console.log(chalk.yellow(`⚠️ Cookies expired for ${domain}`));
                return null;
            }

            console.log(chalk.green(`✅ Loaded cookies for ${domain}`));
            return cookieData;

        } catch (error) {
            console.log(chalk.red(`❌ Error loading cookies: ${error.message}`));
            return null;
        }
    }

    /**
     * บันทึก cookies ลงไฟล์
     */
    saveCookies(domain, cookies, headers = {}) {
        try {
            const cookieFile = path.join(this.cookiesDir, `${domain.replace(/\./g, '-')}-cookies.json`);
            
            const cookieData = {
                domain: domain,
                cookies: cookies,
                headers: headers,
                timestamp: new Date().toISOString(),
                expires: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() // 24 hours
            };

            fs.writeFileSync(cookieFile, JSON.stringify(cookieData, null, 2));
            console.log(chalk.green(`✅ Saved cookies for ${domain}`));

        } catch (error) {
            console.log(chalk.red(`❌ Error saving cookies: ${error.message}`));
        }
    }

    /**
     * แปลง cookies เป็น string สำหรับ HTTP headers
     */
    cookiesToString(cookies) {
        if (!cookies) return '';
        
        return Object.entries(cookies)
            .map(([name, value]) => `${name}=${value}`)
            .join('; ');
    }

    /**
     * แปลง cookies เป็น array สำหรับ Puppeteer
     */
    cookiesToArray(cookies, domain) {
        if (!cookies) return [];
        
        return Object.entries(cookies).map(([name, value]) => ({
            name: name,
            value: value,
            domain: domain,
            path: '/',
            httpOnly: false,
            secure: true,
            sameSite: 'Lax'
        }));
    }

    /**
     * สร้าง HTTP headers พร้อม cookies
     */
    createHeaders(domain = 'loyalty.campnetwork.xyz') {
        const cookieData = this.loadCookies(domain);
        
        if (!cookieData) {
            return {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
                'Accept-Encoding': 'gzip, deflate, br',
                'Cache-Control': 'no-cache',
                'Pragma': 'no-cache'
            };
        }

        const headers = {
            ...cookieData.headers,
            'Cookie': this.cookiesToString(cookieData.cookies)
        };

        console.log(chalk.blue(`🍪 Using cookies: ${Object.keys(cookieData.cookies).join(', ')}`));
        return headers;
    }

    /**
     * ตรวจสอบว่า cookies ยังใช้ได้หรือไม่
     */
    async testCookies(domain = 'loyalty.campnetwork.xyz') {
        const axios = require('axios');
        const headers = this.createHeaders(domain);
        
        try {
            console.log(chalk.yellow('🧪 Testing cookies...'));
            
            const response = await axios.get(`https://${domain}/loyalty?referral_code=KAAGYCVA`, {
                headers: headers,
                timeout: 10000,
                validateStatus: () => true // Don't throw on 4xx/5xx
            });

            if (response.status === 200 && !response.data.includes('Just a moment')) {
                console.log(chalk.green('✅ Cookies are working!'));
                return true;
            } else if (response.status === 403 || response.data.includes('Just a moment')) {
                console.log(chalk.red('❌ Cookies expired or blocked by Cloudflare'));
                return false;
            } else {
                console.log(chalk.yellow(`⚠️ Unexpected response: ${response.status}`));
                return false;
            }

        } catch (error) {
            console.log(chalk.red(`❌ Cookie test failed: ${error.message}`));
            return false;
        }
    }

    /**
     * ลบ cookies ที่หมดอายุ
     */
    cleanExpiredCookies() {
        try {
            const files = fs.readdirSync(this.cookiesDir);
            let cleaned = 0;

            for (const file of files) {
                if (file.endsWith('-cookies.json')) {
                    const filePath = path.join(this.cookiesDir, file);
                    const cookieData = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                    
                    if (cookieData.expires && new Date(cookieData.expires) < new Date()) {
                        fs.unlinkSync(filePath);
                        cleaned++;
                    }
                }
            }

            if (cleaned > 0) {
                console.log(chalk.yellow(`🧹 Cleaned ${cleaned} expired cookie files`));
            }

        } catch (error) {
            console.log(chalk.red(`❌ Error cleaning cookies: ${error.message}`));
        }
    }
}

module.exports = CookieManager; 