/**
 * 随手记 - 语音识别适配器（已预留第三方 SDK / 后端接口扩展点）
 *
 * 后续接入 Whisper / 阿里云 / 讯飞 / 火山引擎（豆包）语音 API 时，只需调用：
 *   window.VoiceAdapter.registerProvider({
 *     name: '我的语音服务',
 *     isSupported: () => true,
 *     start({ onPartial, onResult, onError, onEnd }) { ... },
 *     stop() { ... }
 *   });
 */
(function (global) {
  'use strict';

  const SpeechRecognitionCtor = global.SpeechRecognition || global.webkitSpeechRecognition || null;

  // 默认浏览器内置 Web Speech API provider（若支持则可用）
  const webSpeechProvider = {
    name: '浏览器语音识别',
    isSupported() {
      return Boolean(SpeechRecognitionCtor);
    },
    _rec: null,
    start({ onPartial, onResult, onError, onEnd }) {
      if (!SpeechRecognitionCtor) {
        onError && onError('当前浏览器暂不支持实时语音识别，已预留接入接口，可先使用下方文本模拟体验。');
        onEnd && onEnd();
        return;
      }

      if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
        onError && onError('iOS Safari 需在 HTTPS 环境下启用麦克风。你可先在下方输入或点示例体验自动识别。');
        onEnd && onEnd();
        return;
      }

      try {
        const rec = new SpeechRecognitionCtor();
        rec.lang = 'zh-CN';
        rec.interimResults = true;
        rec.continuous = false;
        rec.maxAlternatives = 1;

        let finalTranscript = '';

        rec.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const txt = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += txt;
            } else {
              interim += txt;
            }
          }
          if (interim || finalTranscript) {
            onPartial && onPartial((finalTranscript + interim).trim());
          }
        };

        rec.onerror = (event) => {
          const code = event && event.error;
          const msgMap = {
            'not-allowed': '未获得麦克风权限，请在 iPhone 设置 → Safari 中允许麦克风。',
            'no-speech': '没有检测到说话声音，请重试。',
            'network': '语音识别网络不可用，可稍后重试或使用下方模拟输入。',
            'audio-capture': '未检测到可用麦克风。'
          };
          onError && onError(msgMap[code] || '语音识别暂时不可用，请使用下方文本模拟。');
        };

        rec.onend = () => {
          if (finalTranscript.trim()) {
            onResult && onResult(finalTranscript.trim());
          }
          this._rec = null;
          onEnd && onEnd();
        };

        this._rec = rec;
        rec.start();
      } catch (err) {
        onError && onError('启动语音识别失败，可先使用下方文本模拟。');
        onEnd && onEnd();
      }
    },
    stop() {
      if (this._rec) {
        try {
          this._rec.stop();
        } catch (_) {
          // ignore
        }
      }
    }
  };

  let activeProvider = webSpeechProvider;
  let isListening = false;

  const VoiceAdapter = {
    registerProvider(provider) {
      if (!provider || typeof provider.start !== 'function' || typeof provider.stop !== 'function') {
        throw new Error('VoiceAdapter provider must implement start() and stop()');
      }
      activeProvider = provider;
    },

    getProviderName() {
      return activeProvider.name || '自定义语音服务';
    },

    isSupported() {
      return typeof activeProvider.isSupported === 'function' ? activeProvider.isSupported() : true;
    },

    isListening() {
      return isListening;
    },

    start(callbacks = {}) {
      if (isListening) return;
      isListening = true;
      activeProvider.start({
        onPartial: callbacks.onPartial,
        onResult: callbacks.onResult,
        onError: callbacks.onError,
        onEnd: () => {
          isListening = false;
          callbacks.onEnd && callbacks.onEnd();
        }
      });
    },

    stop() {
      if (!isListening) return;
      activeProvider.stop();
      isListening = false;
    }
  };

  global.VoiceAdapter = VoiceAdapter;
})(window);
