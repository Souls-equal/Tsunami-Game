import { PROFILE_KEY } from "../config.js";
import { emptyBook, readBook, record } from "../core/logbook.js";

export function loadBook(api, guard, id) {
  try {
    return { data: readBook(api.getPlayerDbValue(id, PROFILE_KEY)), writable: true, dirty: false };
  } catch (error) {
    // Une lecture en panne n'autorise pas à écraser un record valide par zéro.
    guard.report("lecture du carnet", error);
    return { data: emptyBook(), writable: false, dirty: false };
  }
}
export function win(api, guard, p, ticks, clean) {
  updateBook(api, guard, p, record(p.book.data, ticks, clean));
}
export function updateBook(api, guard, p, data) {
  p.book.data = data;
  p.book.dirty = true;
  saveBook(api, guard, p);
}
export function saveBook(api, guard, p) {
  if (!p.book.dirty || !p.book.writable) return;
  try {
    api.setPlayerDbValue(p.id, PROFILE_KEY, JSON.stringify({ v: 2, ...p.book.data }));
    p.book.dirty = false;
  } catch (error) {
    guard.report("sauvegarde du carnet", error);
  }
}
