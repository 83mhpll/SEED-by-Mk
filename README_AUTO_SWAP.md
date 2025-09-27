# SUPR Auto Swap Monitor

ระบบตรวจสอบและ swap $SUPR เป็น USDC อัตโนมัติบน Superseed Network

## 🚀 Features

- **Continuous Monitoring**: ตรวจสอบกระเป๋าเงินอย่างต่อเนื่อง
- **Auto Swap**: Swap $SUPR เป็น USDC อัตโนมัติเมื่อตรวจพบ
- **Multiple Notifications**: ส่งแจ้งเตือนผ่าน Discord, Telegram, Webhook
- **Real-time Statistics**: ติดตามสถิติการทำงาน
- **Error Handling**: จัดการข้อผิดพลาดอย่างสมบูรณ์
- **Configurable**: ปรับแต่งได้ตามต้องการ

## 📋 Requirements

- Node.js >= 18.0.0
- Private keys ของกระเป๋าที่ต้องการ monitor
- ETH สำหรับ gas fees
- Internet connection

## 🛠️ Installation

1. **Clone repository**:
```bash
git clone https://github.com/yourusername/superseed-auto-swap-monitor.git
cd superseed-auto-swap-monitor
```

2. **Install dependencies**:
```bash
npm install
```

3. **Setup environment**:
```bash
cp .env_auto_swap.example .env_auto_swap
```

4. **Configure settings**:
Edit `.env_auto_swap` file with your settings.

## ⚙️ Configuration

### Environment Variables

```env
# Network Settings
SEED_RPC_URL=https://mainnet.superseed.xyz
SEED_CHAIN_ID=5330

# Token Settings
SUPR_ADDRESS=0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B
USDC_ADDRESS=0xC316C8252B5F2176d0135Ebb0999E99296998F2e
SUPR_PRICE=434.46

# Monitoring Settings
CHECK_INTERVAL=30000          # 30 seconds
MIN_SWAP_AMOUNT=0.1          # Minimum SUPR to trigger swap
MAX_SWAP_AMOUNT=1000000      # Maximum SUPR to swap
AUTO_SWAP_ENABLED=true       # Enable auto swap

# Notification Settings
NOTIFICATION_ENABLED=true
DISCORD_WEBHOOK=https://discord.com/api/webhooks/YOUR_WEBHOOK
TELEGRAM_BOT_TOKEN=YOUR_BOT_TOKEN
TELEGRAM_CHAT_ID=YOUR_CHAT_ID
WEBHOOK_URL=https://your-webhook-url.com

# Wallet Settings
PRIVATE_KEY_FILE=privatekey.txt
```

### Private Key File

Create `privatekey.txt` with your private keys (one per line):
```
0x1234567890123456789012345678901234567890123456789012345678901234
0xabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcd
```

## 🚀 Usage

### Basic Usage

```bash
# Start monitoring
npm start

# Or directly
node auto_swap_monitor.js
```

### Development Mode

```bash
# Start with auto-restart
npm run dev
```

### Testing

```bash
# Run tests
npm test

# Or directly
node test_auto_swap.js
```

## 📊 Monitoring

### Real-time Statistics

The monitor provides real-time statistics:

```
📊 Auto Swap Monitor Statistics:
⏱️ Duration: 15 minutes
🔍 Total Checks: 30
🔄 Total Swaps: 5
✅ Successful Swaps: 4
❌ Failed Swaps: 1
💰 Total Swapped: 1250.50 SUPR
👛 Monitored Wallets: 10
📈 Success Rate: 80.00%
```

### Notifications

#### Discord Notification
```
🎉 Auto Swap Successful!
Wallet: 0x1234...5678
Swapped: 100.5 SUPR → 0.23 USDC
TX Hash: 0xabcd...efgh
Gas Used: 150000
Time: 2024-01-01T12:00:00.000Z
```

#### Telegram Notification
```
🎉 Auto Swap Successful!
Wallet: 0x1234...5678
Swapped: 100.5 SUPR → 0.23 USDC
TX Hash: 0xabcd...efgh
Gas Used: 150000
Time: 2024-01-01T12:00:00.000Z
```

## 🔧 Advanced Configuration

### Custom Check Interval

```env
# Check every 10 seconds
CHECK_INTERVAL=10000

# Check every 5 minutes
CHECK_INTERVAL=300000
```

### Custom Swap Amounts

```env
# Minimum 0.5 SUPR to trigger swap
MIN_SWAP_AMOUNT=0.5

# Maximum 5000 SUPR per swap
MAX_SWAP_AMOUNT=5000
```

### Notification Settings

```env
# Enable/disable notifications
NOTIFICATION_ENABLED=true

# Discord webhook
DISCORD_WEBHOOK=https://discord.com/api/webhooks/YOUR_WEBHOOK

# Telegram bot
TELEGRAM_BOT_TOKEN=1234567890:ABCDEFGHIJKLMNOPQRSTUVWXYZ
TELEGRAM_CHAT_ID=123456789

# Generic webhook
WEBHOOK_URL=https://your-webhook-url.com
```

## 🧪 Testing

### Run All Tests

```bash
npm test
```

### Test Results

```
🧪 Testing: Configuration Validation
✅ Configuration Validation passed - Configuration loaded successfully

🧪 Testing: Wallet Loading
✅ Wallet Loading passed - Loaded 5 wallets

🧪 Testing: Network Connection
✅ Network Connection passed - Connected to SEED network (Block: 1234567)

🧪 Testing: Swap Manager Initialization
✅ Swap Manager Initialization passed - Swap manager initialized successfully

🧪 Testing: Direct Swap Manager Initialization
✅ Direct Swap Manager Initialization passed - Direct swap manager initialized successfully

🧪 Testing: Price Fetcher Initialization
✅ Price Fetcher Initialization passed - Price fetcher initialized successfully

🧪 Testing: Wallet Balance Check
✅ Wallet Balance Check passed - Balance: 0.0 SUPR

🧪 Testing: Notification System
✅ Notification System passed - Notification system working

📊 Test Results:
═══════════════════════════════════════
🧪 Total Tests: 8
✅ Passed: 8
❌ Failed: 0
📈 Success Rate: 100.00%

🎉 All tests passed! Auto Swap Monitor is ready to use.
```

## 🔄 N8N Integration

### N8N Workflow

Import the provided `n8n_workflow.json` into your N8N instance:

1. Open N8N interface
2. Go to Workflows
3. Click "Import from File"
4. Select `n8n_workflow.json`
5. Configure webhook URLs and API keys
6. Activate the workflow

### N8N Workflow Features

- **Cron Trigger**: Runs every 30 seconds
- **Balance Check**: Checks SUPR balance for each wallet
- **Auto Swap**: Executes swap when balance is detected
- **Notifications**: Sends notifications on success/failure
- **Error Handling**: Handles failed transactions
- **Gas Estimation**: Estimates gas before execution
- **Price Monitoring**: Monitors ETH, USDC, and SUPR prices

## 📈 Performance

### Recommended Settings

```env
# For high-frequency monitoring
CHECK_INTERVAL=15000          # 15 seconds
MIN_SWAP_AMOUNT=0.1          # 0.1 SUPR minimum
AUTO_SWAP_ENABLED=true       # Enable auto swap

# For low-frequency monitoring
CHECK_INTERVAL=300000         # 5 minutes
MIN_SWAP_AMOUNT=1.0          # 1 SUPR minimum
AUTO_SWAP_ENABLED=false      # Disable auto swap
```

### Gas Optimization

The monitor uses optimized gas settings:

- **Gas Price**: 0.00001% above current price
- **Gas Limit**: Estimated with 0.01% buffer
- **Max Gas Price**: Capped at 0.001 gwei
- **Auto Sign**: Enabled for maximum speed

## 🛡️ Security

### Best Practices

1. **Private Keys**: Store private keys securely
2. **Environment Variables**: Never commit `.env` files
3. **Network Security**: Use secure RPC endpoints
4. **Monitoring**: Monitor for unusual activity
5. **Backup**: Regular backup of configuration

### Security Checklist

- [ ] Private keys stored securely
- [ ] Environment variables configured
- [ ] RPC endpoints verified
- [ ] Gas limits set appropriately
- [ ] Notifications configured
- [ ] Error handling enabled

## 🚨 Troubleshooting

### Common Issues

#### 1. "No wallets found"
**Solution**: Check `privatekey.txt` file exists and contains valid private keys.

#### 2. "Failed to initialize monitor"
**Solution**: Check network connection and RPC endpoint.

#### 3. "Swap failed: Insufficient balance"
**Solution**: Ensure wallet has enough ETH for gas fees.

#### 4. "Notification failed"
**Solution**: Check webhook URLs and API keys.

### Debug Mode

```bash
# Enable debug logging
LOG_LEVEL=debug node auto_swap_monitor.js
```

### Log Files

```bash
# View log file
tail -f auto_swap_monitor.log
```

## 📚 API Reference

### AutoSwapMonitor Class

```javascript
const monitor = new AutoSwapMonitor();

// Initialize
await monitor.initialize();

// Start monitoring
await monitor.start();

// Stop monitoring
monitor.stop();

// Check wallet balance
const balance = await monitor.checkWalletBalance(wallet);

// Perform auto swap
const result = await monitor.performAutoSwap(wallet, amount);

// Send notification
await monitor.sendNotification('success', data);
```

### Configuration Methods

```javascript
// Load wallets
const wallets = monitor.loadWallets();

// Check configuration
monitor.showHelp();

// Get statistics
monitor.showStats();
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## 📄 License

MIT License - see LICENSE file for details.

## 🆘 Support

- **GitHub Issues**: [Create an issue](https://github.com/yourusername/superseed-auto-swap-monitor/issues)
- **Discord**: [Join our Discord](https://discord.gg/your-discord)
- **Telegram**: [Join our Telegram](https://t.me/your-telegram)

## 🔗 Links

- **Superseed Network**: https://mainnet.superseed.xyz
- **Documentation**: https://docs.superseed.xyz
- **GitHub Repository**: https://github.com/yourusername/superseed-auto-swap-monitor
- **N8N Workflow**: Import `n8n_workflow.json`

---

**⚠️ Disclaimer**: This software is for educational purposes only. Use at your own risk. Always test with small amounts first.
