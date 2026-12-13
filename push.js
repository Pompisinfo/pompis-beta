// Notificaciones de bajada de precio de Pompis (Web Push).
// La app Flutter llama a estas funciones desde lib/push_web.dart.
(function () {
  var SW_URL = '/push-sw.js';
  var SW_SCOPE = '/avisos/';

  function base64UrlABytes(texto) {
    var relleno = '='.repeat((4 - (texto.length % 4)) % 4);
    var b64 = (texto + relleno).replace(/-/g, '+').replace(/_/g, '/');
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function registro() {
    return navigator.serviceWorker
      .register(SW_URL, { scope: SW_SCOPE })
      .then(function (reg) {
        if (reg.active) return reg;
        return new Promise(function (resolve) {
          var sw = reg.installing || reg.waiting;
          if (!sw) return resolve(reg);
          sw.addEventListener('statechange', function () {
            if (sw.state === 'activated') resolve(reg);
          });
        });
      });
  }

  // Android/Chrome: guarda el aviso de instalación para lanzarlo con un botón.
  var avisoInstalar = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    avisoInstalar = e;
  });

  window.pompisInstalar = {
    // 'instalada' | 'ios' | 'android' | 'otro' (ordenador u otros)
    estado: function () {
      var instalada = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        navigator.standalone === true;
      if (instalada) return 'instalada';
      var ua = navigator.userAgent;
      if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
      if (/android/i.test(ua)) return 'android';
      return 'otro';
    },
    puedeInstalarDirecto: function () { return avisoInstalar !== null; },
    instalar: function () {
      if (!avisoInstalar) return Promise.resolve('no');
      var e = avisoInstalar;
      avisoInstalar = null;
      e.prompt();
      return e.userChoice.then(function (r) { return r && r.outcome === 'accepted' ? 'si' : 'no'; });
    }
  };

  window.pompisPush = {
    soportado: function () {
      return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    },

    // En iPhone/iPad las notificaciones web solo funcionan con Pompis añadido a la pantalla de inicio.
    necesitaInstalarEnIphone: function () {
      var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      var instalada = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        navigator.standalone === true;
      return ios && !instalada;
    },

    suscribir: function (clavePublica) {
      if (Notification.permission === 'denied') {
        return Promise.reject(new Error('permiso_bloqueado'));
      }
      return Notification.requestPermission().then(function (permiso) {
        if (permiso === 'denied') throw new Error('permiso_bloqueado');
        if (permiso !== 'granted') throw new Error('permiso_sin_respuesta');
        return registro();
      }).then(function (reg) {
        return reg.pushManager.getSubscription().then(function (actual) {
          return actual || reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: base64UrlABytes(clavePublica)
          });
        }).then(function (sub) {
          reg.showNotification('🔔 Avisos de Pompis activados', {
            body: 'Te avisaremos cuando baje el precio de los pañales de tu talla.',
            icon: '/icons/Icon-192.png',
            badge: '/icons/Icon-192.png'
          });
          return JSON.stringify(sub.toJSON());
        });
      });
    },

    endpointActual: function () {
      if (!('serviceWorker' in navigator)) return Promise.resolve('');
      return navigator.serviceWorker.getRegistration(SW_SCOPE).then(function (reg) {
        if (!reg) return '';
        return reg.pushManager.getSubscription().then(function (sub) {
          return sub ? sub.endpoint : '';
        });
      }).catch(function () { return ''; });
    },

    darDeBaja: function () {
      if (!('serviceWorker' in navigator)) return Promise.resolve('');
      return navigator.serviceWorker.getRegistration(SW_SCOPE).then(function (reg) {
        if (!reg) return '';
        return reg.pushManager.getSubscription().then(function (sub) {
          if (!sub) return '';
          var endpoint = sub.endpoint;
          return sub.unsubscribe().then(function () { return endpoint; });
        });
      }).catch(function () { return ''; });
    }
  };
})();

// ---------------------------------------------------------------------------
// Enlaces directos a pestañas: pompis.es/#panales, #toallitas, #cuidado, #bebe.
// Solo se reescribe la dirección (replaceState, conservando el estado de Flutter):
// el historial y el botón "atrás" los sigue gestionando Flutter.
// ---------------------------------------------------------------------------
(function () {
  var PESTANAS = ['inicio', 'panales', 'toallitas', 'cuidado', 'bebe'];
  // Se lee antes de que Flutter arranque y reescriba la dirección.
  var hashInicial = (location.hash || '').replace('#', '').replace('/', '').toLowerCase();

  window.pompisNav = {
    pestanaInicial: function () {
      var i = PESTANAS.indexOf(hashInicial);
      hashInicial = '';
      return i;
    },
    ir: function (i) {
      var nombre = PESTANAS[i] || 'inicio';
      var destino = nombre === 'inicio' ? location.pathname + location.search : '#' + nombre;
      if ((location.pathname + location.search + location.hash) === destino ||
          location.hash === '#' + nombre) return;
      try { history.replaceState(history.state, '', destino); } catch (e) {}
    },
    alVolver: function () { /* el "atrás" lo gestiona Flutter */ }
  };

  // Flutter cambia el idioma de la página a inglés al arrancar: lo dejamos en español.
  var html = document.documentElement;
  new MutationObserver(function () {
    if (html.lang !== 'es') html.lang = 'es';
  }).observe(html, { attributes: true, attributeFilter: ['lang'] });
})();
