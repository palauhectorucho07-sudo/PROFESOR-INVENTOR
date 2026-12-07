// Se carga antes de pintar para aplicar el tema elegido sin parpadeos (claro si no se ha elegido nada)
// Que ninguna otra página pueda meter esta web dentro de un marco para engañar con clics falsos
if (window.top !== window.self) {
  document.documentElement.style.display = 'none';
  try { window.top.location = window.self.location.href; } catch { /* si no deja, se queda en blanco */ }
}
try { if (localStorage.getItem('pi_tema') === 'oscuro') document.documentElement.dataset.tema = 'oscuro'; } catch { /* sin almacenamiento */ }
