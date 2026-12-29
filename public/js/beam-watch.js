setTimeout(function () {
      if (!window.__ghostBeamBooted) {
        var el = document.getElementById('recv-status');
        if (el) el.textContent = 'Script blocked or not loaded — clear browser cache and reload.';
      }
    }, 2000);
  