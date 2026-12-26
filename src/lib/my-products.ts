// Розділ кабінету «Мої продукти» (docs/superpowers/specs/2026-12-26-my-products-design.md):
// з відповідей api.litopys.win і litograph.pro/app/api — рядки для сторінки.

export function fmtDay(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

const LITOPYS_TYPES: Record<string, string> = { full: 'Повна', jbd: 'ЖБД', br: 'ЖОВтР', trial: 'Демо' };

// Той самий розрахунок безстроковості, що на сторінці «Ліцензія».
function isPerpetual(license: any): boolean {
  const expires = license?.expiresAt ? new Date(license.expiresAt) : null;
  const created = license?.createdAt ? new Date(license.createdAt) : null;
  if (!expires || isNaN(expires.getTime())) return true;
  if (created && !isNaN(created.getTime())) return expires <= created;
  return expires.getFullYear() < 2024;
}

export type ProductLine = { title: string; detail: string };

export function litopysLicenseLine(license: any, seatsCount: number): ProductLine | null {
  if (!license) return null;
  const until = isPerpetual(license) ? 'безстрокова' : `до ${fmtDay(license.expiresAt)}`;
  return {
    title: LITOPYS_TYPES[license.type] ?? 'Ліцензія',
    detail: until + (seatsCount > 0 ? ` · ${seatsCount} ПК` : ''),
  };
}

function litographPhaseText(access: any): string {
  switch (access?.phase) {
    case 'active': return 'діє' + (access.fullEndsAt ? ` до ${fmtDay(access.fullEndsAt)}` : '');
    case 'trial': return '';
    case 'archive': return `«Архів» до ${fmtDay(access.archiveEndsAt)}`;
    case 'grace': return `скінчилась, лише перегляд до ${fmtDay(access.closesAt)}`;
    case 'pending': return `оформлення на перевірці, лише перегляд до ${fmtDay(access.closesAt)}`;
    default: return '';
  }
}

// Без ліцензії LitoGraph (сервер усім віддає тріал) — null: «немає ліцензії».
export function litographLicenseLine(session: any): ProductLine | null {
  if (!session?.license) return null;
  const lic = session.license;
  const title = lic?.type === 'trial' ? 'Тріал'
    : lic && !lic.expiresAt ? 'Безстрокова'
    : lic ? 'Місячна' : 'LitoGraph';
  return { title, detail: litographPhaseText(session.access) };
}

// null — збирати шрифт можна; інакше причина, чому ні.
export function litographBuildBlock(session: any): string | null {
  if (!session || session.access?.canBuild) return null;
  const text = litographPhaseText(session.access) || 'зараз зібрати шрифт не можна';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export type PurchasedFont = {
  name: string;
  orderId: number;
  itemIndex: number;
  boughtAt: string;
  state: 'ready' | 'waiting' | 'rejected';
};

const STATE_RANK = { ready: 2, waiting: 1, rejected: 0 } as const;

// Кожен куплений шрифт один раз: оплачений важить більше за відхилений, далі новіший.
export function purchasedFonts(orders: any[]): PurchasedFont[] {
  const best = new Map<string, PurchasedFont>();
  for (const order of orders || []) {
    (order.items || []).forEach((item: any, itemIndex: number) => {
      const isFont = String(item.id || '').startsWith('font-') || Boolean(item.downloadFile);
      if (!isFont) return;
      const state: PurchasedFont['state'] = order.status === 'Відхилено' ? 'rejected'
        : item.confirmed && item.downloadFile ? 'ready' : 'waiting';
      const font: PurchasedFont = {
        name: String(item.name || '').replace(/^шрифт\s+/i, '').trim(),
        orderId: order.id,
        // Справжня позиція в замовленні: закриті адміном шрифти сервер не віддає.
        itemIndex: Number.isInteger(item.index) ? item.index : itemIndex,
        boughtAt: order.createdAt,
        state,
      };
      const key = item.id || item.name;
      const prev = best.get(key);
      const better = !prev || STATE_RANK[state] > STATE_RANK[prev.state]
        || (STATE_RANK[state] === STATE_RANK[prev.state] && new Date(font.boughtAt) > new Date(prev.boughtAt));
      if (better) best.set(key, font);
    });
  }
  return [...best.values()].sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}
