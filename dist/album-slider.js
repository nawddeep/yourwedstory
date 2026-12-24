/* Album slider: centred, looping photographs with arrows, drag, swipe and keyboard. */
(function () {
 'use strict';
 var strip = document.querySelector('.album-strip');
 if (!strip) return;
 var cells = Array.from(strip.querySelectorAll('figure'));
 var photos = cells.map(function (cell) { return cell.querySelector('[data-artwork]'); });
 var reduced = matchMedia('(prefers-reduced-motion: reduce)');
 var starts = [], widths = [], total = 0, view = 0, gap = 10;
 var position = 0, target = 0, index = 0, frame = 0, last = 0;
 var drag = null, suppressClick = false;

 function mod(value, size) { return ((value % size) + size) % size; }
 function centre(i) { return starts[i] + widths[i] / 2; }
 /* The loop offset of a photograph's centre nearest to the given position. */
 function nearest(i, from) { var delta = mod(centre(i) - from + total / 2, total) - total / 2; return from + delta; }

 function paint() {
  cells.forEach(function (cell, i) {
   var x = nearest(i, position) - position + view / 2 - widths[i] / 2;
   cell.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
   cell.style.visibility = x > view || x + widths[i] < 0 ? 'hidden' : 'visible';
  });
 }
 function preload() {
  for (var step = -2; step <= 3; step++) photos[mod(index + step, cells.length)].querySelector('img').loading = 'eager';
 }
 function tick(now) {
  var elapsed = Math.min(50, now - last); last = now;
  position += (target - position) * (1 - Math.exp(-elapsed / 130));
  if (Math.abs(target - position) < .3) { position = target = mod(target, total); frame = 0; }
  else frame = requestAnimationFrame(tick);
  paint();
 }
 function settle() {
  if (reduced.matches) { position = target = mod(target, total); paint(); return; }
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
 }
 function go(i, from) { index = mod(i, cells.length); target = nearest(index, from === undefined ? target : from); preload(); settle(); }
 function closest(at) {
  var best = 0, distance = Infinity;
  cells.forEach(function (cell, i) { var d = Math.abs(nearest(i, at) - at); if (d < distance) { distance = d; best = i; } });
  return best;
 }
 function measure() {
  view = strip.clientWidth;
  widths = cells.map(function (cell) { return cell.getBoundingClientRect().width; });
  gap = view < 768 ? 12 : 10;
  total = 0;
  starts = widths.map(function (width) { var start = total; total += width + gap; return start; });
  if (frame) { cancelAnimationFrame(frame); frame = 0; }
  position = target = centre(index); paint();
 }

 strip.classList.add('is-slider');
 strip.scrollLeft = 0;
 measure(); preload();
 addEventListener('resize', measure, { passive: true });

 document.querySelectorAll('[data-strip-step]').forEach(function (button) {
  button.addEventListener('click', function () { go(index + Number(button.dataset.stripStep)); });
 });
 strip.addEventListener('keydown', function (event) {
  var step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
  if (!step) return;
  event.preventDefault();
  go(index + step);
  cells[index].style.visibility = 'visible';
  photos[index].focus({ preventScroll: true });
 });
 /* Only the centred photograph is a tab stop; arrow keys move between photographs. */
 function tabStops() { photos.forEach(function (photo, i) { photo.tabIndex = i === index ? 0 : -1; }); }
 var baseGo = go;
 go = function (i, from) { baseGo(i, from); tabStops(); };
 tabStops();
 strip.addEventListener('scroll', function () { strip.scrollLeft = 0; });

 strip.addEventListener('dragstart', function (event) { event.preventDefault(); });
 strip.addEventListener('pointerdown', function (event) {
  if (event.button !== 0) return;
  suppressClick = false;
  drag = { id: event.pointerId, x: event.clientX, from: position, moved: false, speed: 0, lastX: event.clientX, time: event.timeStamp };
 });
 addEventListener('pointermove', function (event) {
  if (!drag || event.pointerId !== drag.id) return;
  var distance = event.clientX - drag.x;
  if (!drag.moved) {
   if (Math.abs(distance) < 6) return;
   drag.moved = true; suppressClick = true;
   if (frame) { cancelAnimationFrame(frame); frame = 0; }
   strip.classList.add('is-dragging');
  }
  var time = Math.max(1, event.timeStamp - drag.time);
  drag.speed = .6 * (event.clientX - drag.lastX) / time + .4 * drag.speed;
  drag.lastX = event.clientX; drag.time = event.timeStamp;
  position = target = drag.from - distance;
  paint();
 });
 function release(event) {
  if (!drag || event.pointerId !== drag.id) return;
  var ended = drag; drag = null;
  strip.classList.remove('is-dragging');
  if (!ended.moved) return;
  var flick = event.timeStamp - ended.time < 80 ? ended.speed : 0;
  var landing = closest(position - flick * 180);
  /* A short, quick swipe always moves on by one photograph. */
  if (landing === index && Math.abs(flick) > .25) landing = index + (flick < 0 ? 1 : -1);
  go(landing, position);
 }
 addEventListener('pointerup', release);
 addEventListener('pointercancel', release);
 strip.addEventListener('click', function (event) {
  if (!suppressClick) return;
  suppressClick = false; event.preventDefault(); event.stopPropagation();
 }, true);

 /* Photographs in the layout and the full-story button open the shared viewer. */
 var returnTo = null;
 function openFrom(trigger, photo) { returnTo = { element: trigger, x: scrollX, y: scrollY }; photo.click(); }
 document.querySelectorAll('[data-gallery-open]').forEach(function (link) {
  link.addEventListener('click', function (event) {
   if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
   var photo = photos[Number(link.dataset.galleryOpen)];
   if (!photo) return;
   event.preventDefault(); suppressClick = false; openFrom(link, photo);
  });
 });
 var full = document.querySelector('[data-open-full-story]');
 if (full) full.addEventListener('click', function () { suppressClick = false; openFrom(full, photos[0]); });
 var viewer = document.querySelector('.work-viewer');
 if (viewer) viewer.addEventListener('close', function () {
  if (!returnTo) return;
  var saved = returnTo; returnTo = null;
  saved.element.focus({ preventScroll: true });
  window.scrollTo({ left: saved.x, top: saved.y, behavior: 'instant' });
 });
})();
