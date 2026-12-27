/** Line icons on a 24px grid, drawn in the text colour. */
const PATHS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  vocab: 'M8 4h12v13H8zM16 17v3H4V8h4M11.5 13.5l2.5-6 2.5 6M12.3 11.5h3.4',
  practice: 'M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v6H4zM13 14h7v6h-7z',
  exams: 'M12 7a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 10.5V14l2.5 1.5M9.5 3.5h5M12 3.5V7',
  tutor: 'M4 5h16v11h-8l-4 4v-4H4zM8 9h8M8 12h5',
  progress: 'M4 4v16h16M8 16v-3M12 16V9M16 16V6',
  reading: 'M12 6.5C10 5 7 4.500 4 5v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500v13',
  listening: 'M4 15v-2a8 8 0 0 1 16 0v2M4 14.500h3.500V20h-2A1.500 1.500 0 0 1 4 18.500zM20 14.500h-3.500V20h2a1.500 1.500 0 0 0 1.500-1.500z',
  writing: 'M4 20l1-4L16 5l3 3L8 19zM13.500 7.500l3 3M13 20h7',
  speaking: 'M12 3.500A2.500 2.500 0 0 0 9.500 6v5.500a2.500 2.500 0 0 0 5 0V6A2.500 2.500 0 0 0 12 3.500zM6 11.500a6 6 0 0 0 12 0M12 17.500v3',
  flame: 'M12 3c.8 3.600 5.500 5.600 5.500 11a5.500 5.500 0 0 1-11 0c0-2 .9-3.600 2-4.700.3 1.500 1 2.400 2 2.700C10 9 10.500 5.600 12 3z',
  target: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
  redo: 'M5 12a7 7 0 1 0 2.300-5.200M5 4v4h4',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  close: 'M6 6l12 12M18 6L6 18',
  search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L20 20',
  arrow: 'M5 12h14M13 6l6 6-6 6',
}
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
}
