// Se carga antes de pintar para aplicar el tema elegido sin parpadeos (claro si no se ha elegido nada)
try { if (localStorage.getItem('pi_tema') === 'oscuro') document.documentElement.dataset.tema = 'oscuro'; } catch { /* sin almacenamiento */ }
