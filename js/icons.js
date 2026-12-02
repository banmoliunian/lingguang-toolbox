/**
 * 一套轻量的内联图标。全部使用 currentColor，方便跟随主题。
 * 工具里可以直接写：Toolbox.icons.spark
 */
(function () {
  const svg = (body, viewBox) =>
    `<svg class="icon" viewBox="${viewBox || '0 0 24 24'}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

  const icons = {
    spark: `<svg class="icon" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" focusable="false"><path d="M16 1.8c.9 7.5 2.7 11.6 6.2 13.5 1.2.6 2.6 1 4.1 1.2-6.9.9-10 4.1-10.9 11.6-.2 1.4-.5 1.4-.7 0-.9-7.5-4-10.7-10.9-11.6 1.5-.2 2.9-.6 4.1-1.2 3.5-1.9 5.3-6 6.2-13.5.2-1.4.7-1.4.9 0Z"/><circle cx="26" cy="5.4" r="1.7" opacity=".55"/><circle cx="6" cy="26.2" r="1.2" opacity=".4"/></svg>`,

    grid: svg('<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>'),
    star: svg('<path d="m12 3.2 2.65 5.37 5.93.86-4.29 4.18 1.01 5.9L12 16.72l-5.3 2.79 1.01-5.9L3.42 9.43l5.93-.86L12 3.2Z"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/>'),
    history: svg('<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4.5V10H9"/><path d="M12 7.5V12l3 1.8"/>'),
    compass: svg('<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2.1 4.9-4.9 2.1 2.1-4.9 4.9-2.1Z"/>'),
    search: svg('<circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4.2 4.2"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    close: svg('<path d="m6 6 12 12M18 6 6 18"/>'),
    chevronLeft: svg('<path d="m14.5 5-7 7 7 7"/>'),
    chevronRight: svg('<path d="m9.5 5 7 7-7 7"/>'),
    chevronDown: svg('<path d="m6 9.5 6 6 6-6"/>'),
    arrowRight: svg('<path d="M4 12h16M14 6l6 6-6 6"/>'),
    arrowUpRight: svg('<path d="M7 17 17 7M8 7h9v9"/>'),
    sun: svg('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
    moon: svg('<path d="M20 14.2A8.4 8.4 0 0 1 9.8 4a8.5 8.5 0 1 0 10.2 10.2Z"/>'),
    lightbulb: svg('<path d="M9 18h6M10 21h4"/><path d="M8.4 14.6a6 6 0 1 1 7.2 0c-.8.6-1.3 1.5-1.3 2.4H9.7c0-.9-.5-1.8-1.3-2.4Z"/>'),
    timer: svg('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4.2l2.8 1.6M9.5 2.8h5M12 2.8V6"/><path d="m18.4 6.1 1.4 1.4"/>'),
    type: svg('<path d="M4 6V4h16v2M12 4v16M8.5 20h7"/>'),
    braces: svg('<path d="M8.5 3.5c-2.2 0-3 1-3 3v2.2c0 1.7-.9 2.5-2.2 2.8v1c1.3.3 2.2 1.1 2.2 2.8V18c0 2 .8 3 3 3M15.5 3.5c2.2 0 3 1 3 3v2.2c0 1.7.9 2.5 2.2 2.8v1c-1.3.3-2.2 1.1-2.2 2.8V18c0 2-.8 3-3 3"/>'),
    palette: svg('<path d="M12 3a9 9 0 0 0 0 18h1.4a2 2 0 0 0 1.2-3.6 2 2 0 0 1 1.2-3.6H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3Z"/><circle cx="7.6" cy="10" r=".8" fill="currentColor"/><circle cx="10.3" cy="6.9" r=".8" fill="currentColor"/><circle cx="14.4" cy="6.8" r=".8" fill="currentColor"/><circle cx="17" cy="9.7" r=".8" fill="currentColor"/>'),
    check: svg('<path d="m5 12.5 4.2 4.2L19 7"/>'),
    checkCircle: svg('<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12 2.4 2.4 4.8-5"/>'),
    circle: svg('<circle cx="12" cy="12" r="7.5"/>'),
    copy: svg('<rect x="8" y="8" width="11.5" height="11.5" rx="2"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>'),
    trash: svg('<path d="M4.5 6.5h15M9.5 6.5V4.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3v1.7M6.5 6.5l.9 12.2c.1 1 .9 1.8 1.9 1.8h5.4c1 0 1.8-.8 1.9-1.8l.9-12.2"/><path d="M10 10.5v6M14 10.5v6"/>'),
    pin: svg('<path d="m9 3 6 1.2-.8 4.1 3 3-.6 2-4.3-.8L9.7 17l-1.4-1.4 4.5-2.7-.8-4.2 2.1-3.2L15 5l-.8-4.1L9 3Z"/><path d="m8.3 15.7-4 4.1"/>'),
    download: svg('<path d="M12 3v12M7 10l5 5 5-5M4.5 20h15"/>'),
    play: svg('<path d="M8 5.2v13.6L19 12 8 5.2Z" fill="currentColor" stroke="none"/>'),
    pause: svg('<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>'),
    rotate: svg('<path d="M20 5v5h-5"/><path d="M19.2 10a7.5 7.5 0 1 0 .7 4.8"/>'),
    archive: svg('<rect x="3.5" y="4" width="17" height="4" rx="1"/><path d="M5 8v10.5c0 .8.7 1.5 1.5 1.5h11c.8 0 1.5-.7 1.5-1.5V8M9.5 12h5"/>'),
    note: svg('<path d="M5 3.5h9.5L19 8v12.5H5V3.5Z"/><path d="M14 3.5V8h4.5M8 12h8M8 15.5h5"/>'),
    tag: svg('<path d="M4 4h7.2l8.6 8.6-7.2 7.2L4 11.2V4Z"/><circle cx="8.2" cy="8.2" r="1.1"/>'),
    zap: svg('<path d="M13 2.5 5.5 13H11l-1 8.5L18.5 11H13l0-8.5Z"/>'),
    external: svg('<path d="M14 4h6v6M20 4l-8.5 8.5"/><path d="M18 14v5.5H4.5V6H10"/>'),
    command: svg('<path d="M9 6.5A2.5 2.5 0 1 0 6.5 9H9V6.5ZM15 6.5A2.5 2.5 0 1 1 17.5 9H15V6.5ZM9 17.5A2.5 2.5 0 1 1 6.5 15H9v2.5ZM15 17.5a2.5 2.5 0 1 0 2.5-2.5H15v2.5ZM9 9h6v6H9V9Z"/>'),
    book: svg('<path d="M3.5 5.5c3.2-.9 5.7-.4 8.5 1.3 2.8-1.7 5.3-2.2 8.5-1.3v13c-3.2-.9-5.7-.4-8.5 1.3-2.8-1.7-5.3-2.2-8.5-1.3v-13Z"/><path d="M12 6.8v13"/>'),
    more: svg('<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>'),
    alert: svg('<path d="M12 3.5 21 20H3L12 3.5Z"/><path d="M12 9v5M12 17.2v.1"/>'),
    info: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.1"/>'),
    sparkles: svg('<path d="m12 3 1.4 4.1L17.5 8.5l-4.1 1.4L12 14l-1.4-4.1-4.1-1.4 4.1-1.4L12 3ZM19 14l.8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8L19 14ZM5 14l.7 1.8 1.8.7-1.8.7L5 19l-.7-1.8-1.8-.7 1.8-.7L5 14Z"/>'),
    beads: svg('<circle cx="8" cy="6" r="2.7"/><circle cx="16" cy="6" r="2.7"/><circle cx="12" cy="12" r="2.7"/><circle cx="8" cy="18" r="2.7"/><circle cx="16" cy="18" r="2.7"/>'),
    package: svg('<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>'),
    minus: svg('<path d="M5 12h14"/>'),
    upload: svg('<path d="M12 16V4M7 9l5-5 5 5M4.5 20h15"/>'),
    undo: svg('<path d="M3.5 8.5h9a5 5 0 0 1 0 10H8"/><path d="m7.5 4.5-4 4 4 4"/>'),
    sliders: svg('<path d="M4 7h6M14 7h6M4 17h10M18 17h2"/><circle cx="12" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>'),
    pencil: svg('<path d="M4 20h4.2L19 9.2a2 2 0 0 0-2.8-2.8L5.4 17.2 4 20Z"/><path d="m13.8 8.6 2.8 2.8"/>'),
    scan: svg('<path d="M8 3.5H5.5A2 2 0 0 0 3.5 5.5V8M16 3.5h2.5a2 2 0 0 1 2 2V8M20.5 16v2.5a2 2 0 0 1-2 2H16M8 20.5H5.5a2 2 0 0 1-2-2V16"/><path d="M7 12h10"/>'),
    image: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17 4.4-4.4 3.1 3.1 2.5-2.5 5 5"/>'),
    piggy: svg('<path d="M4.2 12.2c0-3 3.1-5.4 6.9-5.4 1.2 0 2.3.3 3.3.8l2.1-1.4v2.7c1.2.9 1.9 2.2 1.9 3.6 0 .8-.2 1.6-.7 2.3v2.2h-2.1v-1.2c-.7.3-1.5.5-2.4.6v1.9H9.9v-1.8c-3.2-.5-5.7-2.5-5.7-4.3Z"/><circle cx="15.2" cy="10.8" r=".7" fill="currentColor"/><path d="M6.1 9.2H4.2M19 12.5h1.5"/>'),
    coins: svg('<ellipse cx="12" cy="6.5" rx="7" ry="3.2"/><path d="M5 6.5v4.2c0 1.8 3.1 3.2 7 3.2s7-1.4 7-3.2V6.5"/><path d="M5 10.7v4.2c0 1.8 3.1 3.2 7 3.2s7-1.4 7-3.2v-4.2"/>'),
    target: svg('<circle cx="12" cy="12" r="8.3"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>')
  };

  window.Icons = Object.freeze(icons);
})();
