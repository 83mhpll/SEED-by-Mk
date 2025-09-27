# 🎓 N8N Tutorial - สอนการใช้งาน N8N อย่างละเอียด

คู่มือการใช้งาน N8N สำหรับระบบ SUPR Auto Swap Monitor

## 📚 Table of Contents

1. [N8N คืออะไร?](#n8n-คืออะไร)
2. [การติดตั้ง N8N](#การติดตั้ง-n8n)
3. [การใช้งานพื้นฐาน](#การใช้งานพื้นฐาน)
4. [การสร้าง Workflow](#การสร้าง-workflow)
5. [การตั้งค่า Nodes](#การตั้งค่า-nodes)
6. [การทดสอบ Workflow](#การทดสอบ-workflow)
7. [การแก้ไขปัญหา](#การแก้ไขปัญหา)
8. [Tips & Tricks](#tips--tricks)

## N8N คืออะไร?

N8N เป็น **workflow automation platform** ที่ช่วยให้คุณสร้าง automation workflows ได้โดยไม่ต้องเขียนโค้ด

### ✨ Features หลัก:
- **Visual Workflow Builder**: สร้าง workflow ด้วย drag & drop
- **400+ Integrations**: เชื่อมต่อกับ services ต่างๆ
- **Self-hosted**: ติดตั้งบน server ของตัวเองได้
- **Open Source**: ฟรีและเปิด source code
- **No-code/Low-code**: ไม่ต้องเขียนโค้ด

## การติดตั้ง N8N

### 1. ติดตั้งผ่าน npm

```bash
# ติดตั้ง N8N globally
npm install -g n8n

# หรือใช้ yarn
yarn global add n8n
```

### 2. ติดตั้งผ่าน Docker

```bash
# Pull N8N image
docker pull n8nio/n8n

# Run N8N container
docker run -it --rm --name n8n -p 5678:5678 n8nio/n8n
```

### 3. ติดตั้งผ่าน Docker Compose

```yaml
version: '3.8'
services:
  n8n:
    image: n8nio/n8n:latest
    container_name: n8n
    restart: unless-stopped
    ports:
      - "5678:5678"
    environment:
      - N8N_BASIC_AUTH_ACTIVE=true
      - N8N_BASIC_AUTH_USER=admin
      - N8N_BASIC_AUTH_PASSWORD=password123
    volumes:
      - n8n_data:/home/node/.n8n

volumes:
  n8n_data:
```

### 4. เริ่มต้นใช้งาน

```bash
# Start N8N
n8n start

# หรือใช้ custom port
n8n start --port 5678
```

เปิดเบราว์เซอร์ไปที่: **http://localhost:5678**

## การใช้งานพื้นฐาน

### 1. สร้าง Account ครั้งแรก

1. เปิด http://localhost:5678
2. กรอกข้อมูล:
   - **First Name**: ชื่อของคุณ
   - **Last Name**: นามสกุล
   - **Email**: อีเมล
   - **Password**: รหัสผ่าน
3. คลิก **Create Account**

### 2. หน้าจอหลัก

- **Workflows**: จัดการ workflows
- **Executions**: ดูประวัติการรัน
- **Settings**: ตั้งค่าระบบ
- **Credentials**: จัดการ API keys

### 3. การสร้าง Workflow ใหม่

1. คลิก **+ Add workflow**
2. ตั้งชื่อ workflow
3. คลิก **Create**

## การสร้าง Workflow

### 1. เริ่มต้นด้วย Trigger

**Trigger** คือจุดเริ่มต้นของ workflow

#### Cron Trigger (แนะนำ)
```json
{
  "rule": {
    "interval": [
      {
        "field": "seconds",
        "secondsInterval": 30
      }
    ]
  }
}
```

#### Webhook Trigger
```json
{
  "httpMethod": "POST",
  "path": "supr-monitor",
  "responseMode": "responseNode"
}
```

### 2. เพิ่ม Nodes

#### HTTP Request Node
```json
{
  "url": "https://mainnet.superseed.xyz",
  "method": "POST",
  "headers": {
    "Content-Type": "application/json"
  },
  "body": {
    "json": {
      "jsonrpc": "2.0",
      "method": "eth_call",
      "params": [
        {
          "to": "0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B",
          "data": "0x70a08231000000000000000000000000{{$json.wallet_address}}"
        },
        "latest"
      ],
      "id": 1
    }
  }
}
```

#### If Condition Node
```json
{
  "conditions": {
    "options": {
      "caseSensitive": true,
      "leftValue": "",
      "typeValidation": "strict"
    },
    "conditions": [
      {
        "id": "balance-check",
        "leftValue": "={{$json.result}}",
        "rightValue": "0x0",
        "operator": {
          "type": "string",
          "operation": "notEqual"
        }
      }
    ],
    "combinator": "and"
  }
}
```

### 3. เชื่อมต่อ Nodes

1. ลากจาก **output** ของ node แรก
2. ไปที่ **input** ของ node ถัดไป
3. ปล่อยเพื่อเชื่อมต่อ

## การตั้งค่า Nodes

### 1. Cron Trigger

**ตั้งค่า:**
- **Interval**: เลือกช่วงเวลา
- **Seconds**: 30 (ทุก 30 วินาที)
- **Timezone**: Asia/Bangkok

**ตัวอย่าง:**
```json
{
  "rule": {
    "interval": [
      {
        "field": "seconds",
        "secondsInterval": 30
      }
    ]
  }
}
```

### 2. HTTP Request

**ตั้งค่า:**
- **Method**: POST
- **URL**: https://mainnet.superseed.xyz
- **Headers**: Content-Type: application/json
- **Body**: JSON payload

**ตัวอย่าง:**
```json
{
  "url": "https://mainnet.superseed.xyz",
  "method": "POST",
  "headers": {
    "Content-Type": "application/json"
  },
  "body": {
    "json": {
      "jsonrpc": "2.0",
      "method": "eth_call",
      "params": [
        {
          "to": "0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B",
          "data": "0x70a08231000000000000000000000000{{$json.wallet_address}}"
        },
        "latest"
      ],
      "id": 1
    }
  }
}
```

### 3. If Condition

**ตั้งค่า:**
- **Condition**: {{$json.result}} != "0x0"
- **Operation**: notEqual
- **Type**: string

**ตัวอย่าง:**
```json
{
  "conditions": {
    "options": {
      "caseSensitive": true,
      "leftValue": "",
      "typeValidation": "strict"
    },
    "conditions": [
      {
        "id": "balance-check",
        "leftValue": "={{$json.result}}",
        "rightValue": "0x0",
        "operator": {
          "type": "string",
          "operation": "notEqual"
        }
      }
    ],
    "combinator": "and"
  }
}
```

### 4. Discord Webhook

**ตั้งค่า:**
- **URL**: https://discord.com/api/webhooks/YOUR_WEBHOOK
- **Method**: POST
- **Content**: ข้อความแจ้งเตือน

**ตัวอย่าง:**
```json
{
  "url": "https://discord.com/api/webhooks/YOUR_WEBHOOK",
  "method": "POST",
  "headers": {
    "Content-Type": "application/json"
  },
  "body": {
    "json": {
      "content": "🎉 SUPR Auto Swap Executed!\nWallet: {{$json.wallet_address}}\nAmount: {{$json.amount}} SUPR\nTX Hash: {{$json.txHash}}"
    }
  }
}
```

### 5. Telegram Bot

**ตั้งค่า:**
- **URL**: https://api.telegram.org/bot{{$json.bot_token}}/sendMessage
- **Method**: POST
- **Chat ID**: {{$json.chat_id}}
- **Text**: ข้อความแจ้งเตือน

**ตัวอย่าง:**
```json
{
  "url": "https://api.telegram.org/bot{{$json.bot_token}}/sendMessage",
  "method": "POST",
  "headers": {
    "Content-Type": "application/json"
  },
  "body": {
    "json": {
      "chat_id": "{{$json.chat_id}}",
      "text": "🎉 SUPR Auto Swap Executed!\nWallet: {{$json.wallet_address}}\nAmount: {{$json.amount}} SUPR\nTX Hash: {{$json.txHash}}",
      "parse_mode": "HTML"
    }
  }
}
```

## การทดสอบ Workflow

### 1. Test Individual Node

1. เลือก node ที่ต้องการทดสอบ
2. คลิก **Execute Node**
3. ดูผลลัพธ์ใน **Output**

### 2. Test Full Workflow

1. คลิก **Execute Workflow**
2. ดูผลลัพธ์ใน **Executions**
3. ตรวจสอบ logs

### 3. Debug Mode

1. เปิด **Debug Mode**
2. ดูข้อมูลที่ส่งผ่านแต่ละ node
3. ตรวจสอบ errors

## การแก้ไขปัญหา

### 1. Common Issues

#### "Workflow not executing"
**สาเหตุ:** Cron trigger ไม่ทำงาน
**แก้ไข:**
- ตรวจสอบ timezone
- ตรวจสอบ interval settings
- ตรวจสอบ workflow status

#### "HTTP Request failed"
**สาเหตุ:** URL หรือ parameters ผิด
**แก้ไข:**
- ตรวจสอบ URL
- ตรวจสอบ headers
- ตรวจสอบ body format

#### "Condition not working"
**สาเหตุ:** Logic condition ผิด
**แก้ไข:**
- ตรวจสอบ data format
- ตรวจสอบ comparison operators
- ตรวจสอบ data types

### 2. Debug Steps

1. **Check Node Output**
   - ดูข้อมูลที่ส่งออกจากแต่ละ node
   - ตรวจสอบ format และ content

2. **Check Error Messages**
   - อ่าน error messages อย่างละเอียด
   - ตรวจสอบ stack trace

3. **Test Individual Nodes**
   - ทดสอบ node แต่ละตัวแยกกัน
   - ตรวจสอบ input/output

4. **Check Credentials**
   - ตรวจสอบ API keys
   - ตรวจสอบ webhook URLs

### 3. Log Files

```bash
# N8N logs
tail -f ~/.n8n/logs/n8n.log

# Docker logs
docker logs n8n

# System logs
journalctl -u n8n
```

## Tips & Tricks

### 1. Performance Optimization

#### Reduce Check Interval
```json
{
  "rule": {
    "interval": [
      {
        "field": "seconds",
        "secondsInterval": 10
      }
    ]
  }
}
```

#### Parallel Processing
```json
{
  "parallel": true,
  "maxConcurrency": 5
}
```

#### Error Handling
```json
{
  "errorHandling": {
    "continueOnError": true,
    "retryOnError": true,
    "maxRetries": 3
  }
}
```

### 2. Best Practices

#### 1. Use Environment Variables
```env
# .env file
DISCORD_WEBHOOK=https://discord.com/api/webhooks/YOUR_WEBHOOK
TELEGRAM_BOT_TOKEN=YOUR_BOT_TOKEN
TELEGRAM_CHAT_ID=YOUR_CHAT_ID
```

#### 2. Add Error Handling
```json
{
  "errorHandling": {
    "continueOnError": true,
    "retryOnError": true,
    "maxRetries": 3,
    "retryDelay": 5000
  }
}
```

#### 3. Use Credentials
- เก็บ API keys ใน Credentials
- ไม่ hardcode ใน workflow
- ใช้ environment variables

#### 4. Add Logging
```json
{
  "logging": {
    "level": "debug",
    "file": "/var/log/n8n/workflow.log"
  }
}
```

### 3. Advanced Features

#### 1. Custom Functions
```javascript
// Balance conversion
function convertBalance(hexBalance) {
  return parseInt(hexBalance, 16) / Math.pow(10, 18);
}

// Gas estimation
function estimateGas(transaction) {
  return transaction.gasLimit * 1.1;
}

// Price calculation
function calculatePrice(amount, rate) {
  return amount * rate;
}
```

#### 2. Data Transformation
```javascript
// Transform data
const transformedData = {
  wallet: $json.wallet_address,
  balance: convertBalance($json.result),
  timestamp: new Date().toISOString()
};
```

#### 3. Conditional Logic
```javascript
// Complex conditions
if ($json.balance > 0.1 && $json.gasPrice < 0.001) {
  return { shouldSwap: true, amount: $json.balance * 0.95 };
} else {
  return { shouldSwap: false, reason: 'Insufficient balance or high gas' };
}
```

### 4. Monitoring & Alerts

#### 1. Health Checks
```json
{
  "healthCheck": {
    "enabled": true,
    "interval": 30000,
    "timeout": 5000
  }
}
```

#### 2. Metrics Collection
```json
{
  "metrics": {
    "enabled": true,
    "collector": "prometheus",
    "port": 9090
  }
}
```

#### 3. Alerting
```json
{
  "alerts": {
    "enabled": true,
    "channels": ["discord", "telegram"],
    "conditions": [
      {
        "metric": "error_rate",
        "threshold": 0.1,
        "operator": "gt"
      }
    ]
  }
}
```

## 🔗 Useful Links

- **N8N Documentation**: https://docs.n8n.io
- **N8N Community**: https://community.n8n.io
- **N8N GitHub**: https://github.com/n8n-io/n8n
- **N8N Nodes**: https://docs.n8n.io/integrations/
- **N8N Examples**: https://docs.n8n.io/examples/

## 📞 Support

### 1. N8N Support
- **Documentation**: https://docs.n8n.io
- **Community Forum**: https://community.n8n.io
- **GitHub Issues**: https://github.com/n8n-io/n8n/issues

### 2. Superseed Support
- **Documentation**: https://docs.superseed.xyz
- **Discord**: https://discord.gg/superseed
- **Telegram**: https://t.me/superseed

### 3. Troubleshooting
```bash
# Check N8N status
n8n status

# Restart N8N
n8n restart

# Check logs
n8n logs

# Update N8N
npm update -g n8n
```

---

**🎯 สรุป**: N8N เป็นเครื่องมือที่ทรงพลังสำหรับการสร้าง automation workflows โดยไม่ต้องเขียนโค้ด เพียงแค่เข้าใจพื้นฐานและฝึกฝน คุณก็สามารถสร้างระบบ automation ที่ซับซ้อนได้แล้ว!
