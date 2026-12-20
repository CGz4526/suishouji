/**
 * 随手记 - 智能花销文本解析模块
 * 支持：
 *  - "午饭 28" / "咖啡18.5" / "28 午饭"
 *  - "中午吃牛肉面花了28块5"
 *  - "打车去机场六十八" / "超市买水果五十块" / "瑞幸咖啡19.9元"
 */
(function (global) {
  'use strict';

  const CATEGORIES = [
    {
      id: 'food',
      name: '饮食',
      emoji: '🍽️',
      color: '#F59E0B',
      keywords: [
        '饭', '餐', '面', '粉', '粥', '外卖', '美团', '饿了么', '火锅', '烧烤', '烤肉',
        '麻辣烫', '饺子', '包子', '面包', '汉堡', '炸鸡', '披萨', '寿司', '炒菜', '夜宵',
        '零食', '甜品', '蛋糕', '冰淇淋', '肯德基', '麦当劳', '早餐', '早饭', '午餐',
        '午饭', '晚餐', '晚饭', '食堂', '餐厅', '聚餐', '米线', '拉面', '麻辣香锅'
      ]
    },
    {
      id: 'shopping',
      name: '购物',
      emoji: '🛍️',
      color: '#EC4899',
      keywords: [
        '淘宝', '京东', '拼多多', '天猫', '抖音', '购物', '衣服', '裤子', '裙子', '鞋',
        '包', '化妆品', '护肤', '口红', '香水', '网购', '便利店', '全家', '罗森', '711',
        '饰品', '手表'
      ]
    },
    {
      id: 'fun',
      name: '娱乐',
      emoji: '🎮',
      color: '#8B5CF6',
      keywords: [
        '电影', '影院', '游戏', '充值', '会员', 'VIP', '视频', '音乐', '网易云', '爱奇艺',
        '腾讯', 'B站', 'ktv', 'KTV', '唱歌', '酒吧', '剧本杀', '密室', '网吧', '演唱会',
        '展览', '话剧', '脱口秀', '抓娃娃', '电玩', '娱乐'
      ]
    },
    {
      id: 'sports',
      name: '运动',
      emoji: '🏃',
      color: '#0D9488',
      keywords: [
        '运动', '健身', '健身房', '跑步', '游泳', '瑜伽', '羽毛球', '篮球', '足球',
        '网球', '乒乓球', '台球', '骑行', '爬山', '徒步', '私教', '蛋白粉', '球拍',
        '球场', '跳绳', '滑雪', '攀岩'
      ]
    },
    {
      id: 'transport',
      name: '交通',
      emoji: '🚕',
      color: '#3B82F6',
      keywords: [
        '打车', '滴滴', '高德', '出租', '地铁', '公交', '加油', '油费', '充电', '停车',
        '过路费', '高速', '单车', '共享单车', '哈啰', '青桔', '打的', '车费', '保养',
        '洗车', '修车', '交通', '机场'
      ]
    },
    {
      id: 'drink',
      name: '饮品',
      emoji: '☕',
      color: '#D97706',
      keywords: [
        '咖啡', '瑞幸', '星巴克', '奶茶', '喜茶', '霸王茶姬', '蜜雪', '茶饮', '茶',
        '饮料', '可乐', '雪碧', '果汁', '矿泉水', '拿铁', '美式', '下午茶', '气泡水'
      ]
    },
    {
      id: 'groceries',
      name: '买菜',
      emoji: '🥬',
      color: '#16A34A',
      keywords: [
        '买菜', '蔬菜', '菜市场', '生鲜', '鸡蛋', '海鲜', '排骨', '五花肉',
        '水果', '苹果', '草莓', '西瓜', '超市', '山姆', '盒马', '叮咚', '朴朴'
      ]
    },
    {
      id: 'travel',
      name: '旅行',
      emoji: '✈️',
      color: '#0EA5E9',
      keywords: [
        '旅行', '旅游', '度假', '飞机', '机票', '高铁', '火车', '动车', '酒店', '民宿',
        '旅馆', '门票', '景点', '签证', '行李', '游乐园', '景区'
      ]
    },
    {
      id: 'digital',
      name: '数码',
      emoji: '📱',
      color: '#4F46E5',
      keywords: [
        '数码', '手机', '电脑', '平板', 'iPad', 'iPhone', '耳机', 'AirPods', '键盘',
        '鼠标', '充电宝', '数据线', '相机', '软件', 'App', '订阅', '云盘', 'iCloud',
        '显示器', '音响'
      ]
    },
    {
      id: 'housing',
      name: '居家',
      emoji: '🏠',
      color: '#6366F1',
      keywords: [
        '房租', '物业', '水电', '电费', '水费', '燃气', '宽带', '网费', '家政', '保洁',
        '家居', '家具', '宜家', '维修', '装修', '取暖费', '居家'
      ]
    },
    {
      id: 'daily',
      name: '日用',
      emoji: '🧴',
      color: '#06B6D4',
      keywords: [
        '纸巾', '洗衣液', '洗发水', '牙膏', '牙刷', '日用', '百货', '话费', '流量',
        '理发', '剪头', '美发', '美甲', '快递', '垃圾袋', '清洁', '洗护', '电池'
      ]
    },
    {
      id: 'health',
      name: '医疗',
      emoji: '💊',
      color: '#EF4444',
      keywords: [
        '医院', '挂号', '看病', '药', '药店', '体检', '牙科', '洗牙', '门诊', '医疗',
        '疫苗', '保健品', '维生素', '创可贴', '口罩', '眼科', '配镜', '眼镜'
      ]
    },
    {
      id: 'study',
      name: '学习',
      emoji: '📚',
      color: '#0284C7',
      keywords: [
        '书', '买书', '书店', '课程', '网课', '学费', '培训', '考试', '报名', '文具',
        '笔记', '资料', '学习', '辅导', '打印', '复印'
      ]
    },
    {
      id: 'pets',
      name: '宠物',
      emoji: '🐾',
      color: '#A16207',
      keywords: [
        '宠物', '猫', '狗', '猫粮', '狗粮', '猫砂', '驱虫', '宠物医院', '绝育', '罐头',
        '冻干', '遛狗', '猫玩具'
      ]
    },
    {
      id: 'social',
      name: '人情',
      emoji: '🧧',
      color: '#F97316',
      keywords: [
        '红包', '份子', '礼金', '请客', '送礼', '礼物', '转账', '借款', '孝敬', '父母',
        '生日', '婚礼', '满月'
      ]
    },
    {
      id: 'other',
      name: '其他',
      emoji: '🧾',
      color: '#6B7280',
      keywords: []
    }
  ];

  const CATEGORY_MAP = CATEGORIES.reduce((acc, c) => {
    acc[c.id] = c;
    return acc;
  }, {});

  function getCategory(id) {
    return CATEGORY_MAP[id] || CATEGORY_MAP.other;
  }

  function detectCategory(text) {
    const t = String(text || '').toLowerCase();
    for (const cat of CATEGORIES) {
      if (cat.id === 'other') continue;
      for (const kw of cat.keywords) {
        if (t.includes(kw.toLowerCase())) {
          return cat.id;
        }
      }
    }
    return 'other';
  }

  // 中文数字解析：支持 零一二两三四五六七八九十百千万 + 块/元/毛/角/点
  const CN_DIGIT = {
    '零': 0, '〇': 0, '一': 1, '壹': 1, '二': 2, '两': 2, '贰': 2,
    '三': 3, '叁': 3, '四': 4, '肆': 4, '五': 5, '伍': 5,
    '六': 6, '陆': 6, '七': 7, '柒': 7, '八': 8, '捌': 8, '九': 9, '玖': 9
  };
  const CN_UNIT = { '十': 10, '拾': 10, '百': 100, '佰': 100, '千': 1000, '仟': 1000, '万': 10000 };

  function parseChineseInt(str) {
    if (!str) return null;
    if (/^\d+$/.test(str)) return parseInt(str, 10);
    let total = 0;
    let section = 0;
    let num = 0;
    let seen = false;

    for (const ch of str) {
      if (ch in CN_DIGIT) {
        num = CN_DIGIT[ch];
        seen = true;
      } else if (ch in CN_UNIT) {
        const unit = CN_UNIT[ch];
        seen = true;
        if (unit === 10000) {
          section = (section + num) * unit;
          total += section;
          section = 0;
          num = 0;
        } else {
          if (num === 0 && unit === 10 && section === 0) num = 1;
          section += num * unit;
          num = 0;
        }
      } else {
        return null;
      }
    }
    if (!seen) return null;
    return total + section + num;
  }

  function parsePriceValue(raw) {
    if (!raw) return null;
    const s = String(raw).trim();

    // 形如 28块5 / 28元5毛 / 28.5元 / 十九块九
    const unitMatch = s.match(/^([0-9零〇一二两三四五六七八九十百千万壹贰叁肆伍陆柒捌玖拾佰仟]+)\s*(?:块|元)\s*([0-9零〇一二两三四五六七八九壹贰叁肆伍陆柒捌玖]?)?(?:毛|角)?([0-9零〇一二两三四五六七八九]?)(?:分)?$/);
    if (unitMatch) {
      const intPart = parseChineseInt(unitMatch[1]);
      if (intPart === null) return null;
      let frac = 0;
      if (unitMatch[2]) {
        const d1 = /^\d$/.test(unitMatch[2]) ? parseInt(unitMatch[2], 10) : CN_DIGIT[unitMatch[2]];
        if (d1 !== undefined) frac += d1 * 0.1;
      }
      if (unitMatch[3]) {
        const d2 = /^\d$/.test(unitMatch[3]) ? parseInt(unitMatch[3], 10) : CN_DIGIT[unitMatch[3]];
        if (d2 !== undefined) frac += d2 * 0.01;
      }
      const val = Math.round((intPart + frac) * 100) / 100;
      return val > 0 ? val : null;
    }

    // 形如 二十点五 / 19点9
    const dotMatch = s.match(/^([0-9零〇一二两三四五六七八九十百千万]+)[点.]([0-9零〇一二两三四五六七八九]+)$/);
    if (dotMatch) {
      const intPart = parseChineseInt(dotMatch[1]);
      if (intPart === null) return null;
      const fracStr = dotMatch[2]
        .split('')
        .map((c) => (/^\d$/.test(c) ? c : (CN_DIGIT[c] !== undefined ? String(CN_DIGIT[c]) : '')))
        .join('');
      const val = parseFloat(`${intPart}.${fracStr}`);
      return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : null;
    }

    // 标准阿拉伯数字
    if (/^\d+(?:\.\d{1,2})?$/.test(s)) {
      const val = parseFloat(s);
      return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : null;
    }

    // 纯中文整数
    const cnVal = parseChineseInt(s);
    if (cnVal !== null && cnVal > 0) return cnVal;

    return null;
  }

  function cleanItemName(name) {
    let s = String(name || '')
      .replace(/[，。！？、,.!?;；:：¥￥]/g, ' ')
      .replace(/(?:今天|刚刚|刚才|中午|早上|晚上|下午|上午|昨天的?|花了|花去|用掉|消费了?|支付了?|付了?|一共|总共|共计|大概|差不多|大约|约)/g, ' ')
      .replace(/(?:吃了|喝了|买了)/g, ' ')
      .replace(/(?:人民币|块钱)/g, ' ')
      .replace(/(?:^|[\s\d])(?:块|元|毛|角|分)(?=$|\s)/g, ' ')
      .replace(/^\s*(?:一杯|一份|一碗|一个|一顿|一瓶|一袋|一辆|一盒|吃|喝)\s*/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    // 若清理过度为空，退回轻度清理
    if (!s) {
      s = String(name || '')
        .replace(/[，。！？,.!?¥￥]/g, '')
        .trim();
    }
    return s;
  }

  function parseExpenseText(input) {
    const raw = String(input || '').trim();
    if (!raw) return null;

    // 1. 先尝试匹配带货币单位的阿拉伯/中文数字，如 "28块5" "19.9元" "五十块" "六十八"
    const patterns = [
      // 阿拉伯数字 + 块/元 + 角/毛
      /(\d+(?:\.\d{1,2})?\s*(?:块|元)(?:\s*\d\s*(?:毛|角)?)?)/,
      // 中文数字 + 块/元 + 角/毛
      /([零〇一二两三四五六七八九十百千万壹贰叁肆伍陆柒捌玖拾佰仟]+\s*(?:块|元)(?:\s*[零〇一二两三四五六七八九]\s*(?:毛|角)?)?)/,
      // ¥ / ￥ + 数字
      /[¥￥]\s*(\d+(?:\.\d{1,2})?)/,
      // 纯阿拉伯数字（优先取最后一个更像金额的）
      /(\d+(?:\.\d{1,2})?)(?!.*\d)/,
      // 句尾或独立的中文数字（至少一个数字/十百千）
      /([零〇一二两三四五六七八九十百千万壹贰叁肆伍陆柒捌玖拾佰仟]{2,}|[一二两三四五六七八九十百千])$/,
      /([零〇一二两三四五六七八九十百千万壹贰叁肆伍陆柒捌玖拾佰仟]{2,})/
    ];

    let matchedToken = null;
    let price = null;
    let matchIndex = -1;

    for (const re of patterns) {
      const m = raw.match(re);
      if (m) {
        const candidate = m[1] || m[0];
        const parsed = parsePriceValue(candidate);
        if (parsed !== null && parsed > 0 && parsed < 10000000) {
          matchedToken = m[0];
          price = parsed;
          matchIndex = m.index;
          break;
        }
      }
    }

    if (price === null) {
      return null;
    }

    const withoutPrice = (raw.slice(0, matchIndex) + ' ' + raw.slice(matchIndex + matchedToken.length)).trim();
    let name = cleanItemName(withoutPrice);
    if (!name) {
      name = '日常支出';
    }
    // 截断过长名称，保持列表整洁
    if (name.length > 20) {
      name = name.slice(0, 20);
    }

    const category = detectCategory(name + ' ' + raw);
    return {
      raw,
      name,
      price: Math.round(price * 100) / 100,
      category
    };
  }

  global.ExpenseParser = {
    CATEGORIES,
    getCategory,
    detectCategory,
    parsePriceValue,
    parseExpenseText
  };
})(window);
