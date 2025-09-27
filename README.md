# 🤖 Superseed Bot - Multi-mode Automation

## 📋 Overview

**Superseed Bot** เป็นบอทอัตโนมัติที่มีหลายโหมดการทำงาน:
- **Multi-chain Bridge**: Bridge ระหว่าง networks (ETH, BASE, SEED, ARB)
- **SUPR → USDC Swap**: Swap SUPR เป็น USDC บน SEED network
- **SUPR → USDC → BASE Bridge**: Swap แล้ว bridge ไป BASE network
- **2M SUPR Fixed**: Swap จำนวนมาก (2M SUPR)

## 🎯 Available Modes

### **1. 🏠 Original Bot (Multi-chain Bridge)**
- **File**: `main.js`
- **Function**: Multi-chain bridging (ETH ↔ BASE ↔ SEED ↔ ARB)
- **Usage**: General purpose bridging
- **Environment**: `.env`

### **2. 💰 SUPR → USDC → BASE Bridge (Flexible)**
- **File**: `main_swap_arb.js`
- **Function**: Swap SUPR to USDC, then bridge to BASE
- **Amount**: Flexible (90% of balance)
- **Environment**: `.env_swap_arb`

### **3. 🔄 SUPR → USDC Swap Only (No Bridge)**
- **File**: `main_swap_only.js`
- **Function**: Swap SUPR to USDC only (no bridge)
- **Amount**: Fixed amount (configurable)
- **Environment**: `.env_swap_only`
- **Features**: 
  - Fixed amount swap (not percentage)
  - Configurable loops and batch size
  - Maximum speed (no delays)
  - Gas optimization

### **4. 💎 2M SUPR Fixed Mode**
- **File**: `main_swap_2m_supr.js`
- **Function**: Swap exactly 2M SUPR to USDC
- **Amount**: Fixed 2M SUPR
- **Environment**: `.env_2m_supr`

## 🚀 Quick Start

### **Step 1: Choose Mode**
```bash
# เลือกโหมดที่ต้องการ
npm run quick-start
```

### **Step 2: Setup Wallets**
```bash
# ใส่ private keys
echo "0x..." > privatekey.txt

# ใส่ proxy list (optional)
echo "ip:port:user:pass" > proxy.txt
```

### **Step 3: Test Bot**
```bash
# ทดสอบระบบ
npm run test-swap-only
```

### **Step 4: Run Bot**
```bash
# รันบอท
npm run swap-only
```

## 🔧 Configuration

### **Mode Selection:**
```bash
# เปลี่ยนโหมด
npm run switch-mode

# ปรับแต่งการตั้งค่า
npm run configure
```

### **Customization Options:**

#### **1. Swap Amount:**
- **Fixed Amount**: Specific SUPR amount (e.g., 1 SUPR)
- **Configurable**: Set in `.env_swap_only` with `FIXED_SWAP_AMOUNT`
- **Not Percentage**: Uses exact amount, not balance percentage

#### **2. Timing:**
- **No Delays**: Maximum speed
- **Fast**: 5-10 min cooldown
- **Realistic**: 30-60 min cooldown

#### **3. Loops:**
- **Configurable**: Set `LOOP=3` in `.env_swap_only`
- **Auto-stop**: Stops automatically after specified loops
- **Examples**: `LOOP=10`, `LOOP=100`, `LOOP=1000`

#### **4. Gas Settings:**
- **Low Gas**: Cheap transactions
- **Medium Gas**: Balanced
- **High Gas**: Fast transactions

## 📊 Mode Comparison

| Mode | File | Function | Amount | Bridge | Speed |
|------|------|----------|--------|--------|-------|
| Original | `main.js` | Multi-chain | Any | Yes | Medium |
| SUPR→USDC→BASE | `main_swap_arb.js` | Swap + Bridge | Flexible | Yes | Fast |
| SUPR→USDC Only | `main_swap_only.js` | Swap Only | Flexible | No | Fastest |
| 2M SUPR Fixed | `main_swap_2m_supr.js` | Large Swap | Fixed | No | Medium |

## 🎯 Use Cases

### **🏠 Original Bot:**
- **When**: ต้องการ bridge หลาย networks
- **Best for**: General purpose bridging
- **Speed**: Medium

### **💰 SUPR → USDC → BASE Bridge:**
- **When**: ต้องการ swap SUPR เป็น USDC แล้ว bridge ไป BASE
- **Best for**: Trading with BASE network
- **Speed**: Fast

### **🔄 SUPR → USDC Swap Only:**
- **When**: ต้องการ swap SUPR เป็น USDC เท่านั้น
- **Best for**: Quick token conversion, fixed amount trading
- **Speed**: Fastest
- **Configuration**: 
  - `FIXED_SWAP_AMOUNT=1` (จำนวน SUPR ที่จะ swap)
  - `LOOP=3` (จำนวนรอบ)
  - `BATCH_SIZE=2` (จำนวนกระเป๋าที่ทำงานพร้อมกัน)

### **💎 2M SUPR Fixed:**
- **When**: ต้องการ swap จำนวนมาก (2M SUPR)
- **Best for**: Large volume trading
- **Speed**: Medium

## 🔧 Management Scripts

### **1. Mode Switching:**
```bash
# เปลี่ยนโหมด
npm run switch-mode
```

### **2. Configuration:**
```bash
# ปรับแต่งการตั้งค่า
npm run configure
```

### **3. Quick Start:**
```bash
# เริ่มต้นอย่างรวดเร็ว
npm run quick-start
```

## 📈 Performance Tips

### **1. Speed Optimization:**
- ใช้ `main_swap_only.js` สำหรับ speed สูงสุด
- ตั้งค่า `COOLDOWN_SEED_MIN_MS=0` และ `COOLDOWN_SEED_MAX_MS=0`
- ตั้งค่า `BATCH_DELAY_MIN=0` และ `BATCH_DELAY_MAX=0`

### **2. Gas Optimization:**
- ใช้ `SEED_BUFFER=0.0001` สำหรับ gas ต่ำ
- ตั้งค่า `AUTO_SIGN_MAX_GAS_PRICE=5` สำหรับ gas price ต่ำ
- ใช้ EIP-1559 transactions

### **3. Success Rate:**
- ใช้ `AUTO_SIGN_ENABLED=true` สำหรับ auto-sign
- ตั้งค่า `AUTO_SIGN_TIMEOUT=30000` สำหรับ timeout
- ใช้ realistic timing สำหรับ human-like behavior

## 🛠️ Troubleshooting

### **Common Issues:**

#### **1. Wrong Mode:**
```
❌ Bot not working as expected
```
**Solution**: ตรวจสอบว่าใช้ไฟล์ .env ที่ถูกต้อง

#### **2. No Wallets:**
```
❌ No wallets found
```
**Solution**: ตรวจสอบไฟล์ `privatekey.txt`

#### **3. Network Error:**
```
❌ Network connection failed
```
**Solution**: ตรวจสอบ RPC URLs ในไฟล์ .env

#### **4. Gas Error:**
```
❌ Gas price too high
```
**Solution**: ลด `AUTO_SIGN_MAX_GAS_PRICE` หรือรอ gas price ลดลง

## 🎯 Summary

**Superseed Bot** มี 4 โหมดหลัก:

1. **🏠 Original Bot**: Multi-chain bridging
2. **💰 SUPR→USDC→BASE**: Swap + Bridge to BASE
3. **🔄 SUPR→USDC Only**: Swap only (fastest)
4. **💎 2M SUPR Fixed**: Large volume trading

**เลือกโหมดตามความต้องการ:**
- **Speed**: ใช้ `main_swap_only.js`
- **Bridge**: ใช้ `main_swap_arb.js`
- **Large Volume**: ใช้ `main_swap_2m_supr.js`
- **General**: ใช้ `main.js`

---

## 🚀 Quick Commands

```bash
# 1. Choose mode
npm run quick-start

# 2. Setup wallets
echo "0x..." > privatekey.txt
echo "0x..." >> privatekey.txt  # เพิ่มกระเป๋าเพิ่ม

# 3. Configure settings
# แก้ไข .env_swap_only:
# FIXED_SWAP_AMOUNT=1    # จำนวน SUPR ที่จะ swap
# LOOP=3                 # จำนวนรอบ
# BATCH_SIZE=2           # จำนวนกระเป๋าที่ทำงานพร้อมกัน

# 4. Test
npm run test-swap-only

# 5. Run
npm run swap-only
```

## 📝 Configuration Examples

### **Single Wallet, 10 Rounds:**
```bash
FIXED_SWAP_AMOUNT=1
LOOP=10
BATCH_SIZE=1
```

### **Two Wallets, 100 Rounds:**
```bash
FIXED_SWAP_AMOUNT=1
LOOP=100
BATCH_SIZE=2
```

### **Multiple Wallets, 1000 Rounds:**
```bash
FIXED_SWAP_AMOUNT=5
LOOP=1000
BATCH_SIZE=5
```

**Bot พร้อมใช้งาน!** 🎯⚡