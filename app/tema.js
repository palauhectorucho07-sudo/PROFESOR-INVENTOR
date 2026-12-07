// Se carga antes de pintar para aplicar el tema elegido sin parpadeos (claro si no se ha elegido nada)
// Que ninguna otra página pueda meter esta web dentro de un marco para engañar con clics falsos
if (window.top !== window.self) {
  document.documentElement.style.display = 'none';
  try { window.top.location = window.self.location.href; } catch { /* si no deja, se queda en blanco */ }
}
// El enlace de "he olvidado la contraseña" vuelve aquí: se apunta antes de que Supabase limpie la dirección
window.PI_RECUPERAR = /[#&]type=recovery/.test(location.hash);
window.PI_ENLACE_MALO = /[#&]error_code=/.test(location.hash);
try { if (localStorage.getItem('pi_tema') === 'oscuro') document.documentElement.dataset.tema = 'oscuro'; } catch { /* sin almacenamiento */ }
