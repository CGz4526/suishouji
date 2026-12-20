/**
 * 随手记 - 语音识别适配器
 */
(function (global) {
  'use strict';

  const SpeechRecognitionCtor = global.SpeechRecognition || global.webkitSpeechRecognition || null;
  const isIOSStandalone = Boolean(global.navigator && global.navigator.standalone === true);

  const webSpeechProvider = {
    name: '浏览器语音识别',
    isSupported() {
      return Boolean(SpeechRecognitionCtor) && !isIOSStandalone;
    },
    _rec: null,
    _timer: null,
    start({ onPartial, onResult, onError, onEnd }) {
      let ended = false;
      const finish = () => {
        if (ended) return;
        ended = true;
        clearTimeout(this._timer);
        this._timer = null;
        this._rec = null;
        onEnd && onEnd();
      };

      if (isIOSStandalone) {
        onError && onError('iPhone 桌面版请点下方文本框，再用输入法键盘上的麦克风听写（更稳定）。');
        finish();
        return;
      }

      if (!SpeechRecognitionCtor) {
        onError && onError('当前浏览器不支持网页语音，请点下方文本框使用输入法语音听写。');
        finish();
        return;
      }

      if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
        onError && onError('当前非 HTTPS 环境无法开启麦克风，请使用输入法语音听写。');
        finish();
        return;
      }

      try {
        // 先清理残留实例，避免重复点击卡死
        if (this._rec) {
          try { this._rec.abort(); } catch (_) {}
          this._rec = null;
        }

        const rec = new SpeechRecognitionCtor();
        rec.lang = 'zh-CN';
        rec.interimResults = true;
        rec.continuous = false;
        rec.maxAlternatives = 1;

        let finalTranscript = '';

        // 最长 15 秒自动收尾，防止任何情况下卡在聆听状态
        this._timer = setTimeout(() => {
          try { rec.abort(); } catch (_) {}
          if (finalTranscript.trim()) {
            onResult && onResult(finalTranscript.trim());
          } else {
            onError && onError('录音超时已自动停止，可重试或使用输入法麦克风。');
          }
          finish();
        }, 15000);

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
            'not-allowed': '未获得麦克风权限，请在手机设置中允许访问麦克风。',
            'no-speech': '没有检测到说话声音，请重试。',
            'network': '语音服务暂时不可用，可用输入法麦克风听写。',
            'audio-capture': '未检测到可用麦克风。',
            'aborted': ''
          };
          const msg = code in msgMap ? msgMap[code] : '语音识别暂时不可用，可用输入法麦克风听写。';
          if (msg) onError && onError(msg);
          finish();
        };

        rec.onend = () => {
          if (finalTranscript.trim()) {
            onResult && onResult(finalTranscript.trim());
          }
          finish();
        };

        this._rec = rec;
        rec.start();
      } catch (err) {
        onError && onError('启动语音识别失败，请点下方文本框使用输入法麦克风。');
        finish();
      }
    },
    stop() {
      clearTimeout(this._timer);
      this._timer = null;
      if (this._rec) {
        const rec = this._rec;
        this._rec = null;
        try {
          rec.abort();
        } catch (_) {
          try { rec.stop(); } catch (__) {}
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
      isListening = false;
      try {
        activeProvider.stop();
      } catch (_) {
        // ignore
      }
    }
  };

  global.VoiceAdapter = VoiceAdapter;
})(window);
