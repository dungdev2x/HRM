'use client';

/** Nut mo rong / thu gon toan bo cay phong ban */
export function TreeControls() {
  function setAll(open: boolean): void {
    document.querySelectorAll<HTMLDetailsElement>('[data-department-tree] details[data-tree-node]').forEach((d) => {
      d.open = open;
    });
  }
  return (
    <span className="flex gap-3">
      <button type="button" onClick={() => setAll(true)} className="hover:text-brand-700">
        Mở rộng tất cả
      </button>
      <button type="button" onClick={() => setAll(false)} className="hover:text-brand-700">
        Thu gọn tất cả
      </button>
    </span>
  );
}
