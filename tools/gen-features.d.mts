export interface Found { server: string[]; ui: string[] }
export function discover(root: string): Found;
export function render(found: Found): { server: string; ui: string };
export function generate(root: string): Found;
