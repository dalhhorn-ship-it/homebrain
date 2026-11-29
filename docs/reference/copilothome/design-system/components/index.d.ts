import type * as React from 'react';

export type Level = 'warning' | 'caution' | 'advisory' | 'clear' | 'idle';
export type KidIndex = 1 | 2 | 3 | 4 | 5;
export interface KidRef { kid: KidIndex; name: string }

export interface IconProps { name: string; size?: number; strokeWidth?: number; title?: string; className?: string; style?: React.CSSProperties }
export declare function Icon(props: IconProps): React.ReactElement;

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'touch';
  icon?: string; trailingIcon?: string; iconOnly?: boolean; round?: boolean; kbd?: string;
}
export declare function Button(props: ButtonProps): React.ReactElement;

export interface KbdProps { children?: React.ReactNode; className?: string }
export declare function Kbd(props: KbdProps): React.ReactElement;

export interface StatusPillProps { level?: Level; compact?: boolean; size?: number; children?: React.ReactNode; className?: string }
export declare function StatusPill(props: StatusPillProps): React.ReactElement;

export interface KidAvatarProps { kid?: KidIndex; name: string; initials?: string; size?: 'xs' | 'sm' | 'md' | 'lg'; showName?: boolean; className?: string }
export declare function KidAvatar(props: KidAvatarProps): React.ReactElement;
export interface KidStackProps { kids: KidRef[]; size?: 'xs' | 'sm' | 'md' | 'lg' }
export declare function KidStack(props: KidStackProps): React.ReactElement;

export interface NavItemProps { icon?: string; leading?: React.ReactNode; label: string; count?: number; alert?: boolean; active?: boolean; href?: string; onClick?: () => void }
export declare function NavItem(props: NavItemProps): React.ReactElement;

export interface ItemRowProps {
  id: string; title: string; level?: Level; kids?: KidRef[]; meta?: string; due?: string;
  dueTone?: 'caution' | 'warning'; selected?: boolean; stacked?: boolean; onClick?: () => void;
}
export declare function ItemRow(props: ItemRowProps): React.ReactElement;

export interface EventCardProps {
  start: string; end?: string; title: string; kid?: KidIndex; kidName?: string; place?: string; driver?: string;
  level?: Level; levelLabel?: string; now?: boolean;
}
export declare function EventCard(props: EventCardProps): React.ReactElement;

export interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> { id: string; label?: string; hint?: string; error?: string }
export declare function TextField(props: TextFieldProps): React.ReactElement;

export interface SegmentedOption { value: string; label: string }
export interface SegmentedProps { options: (string | SegmentedOption)[]; value?: string; defaultValue?: string; onChange?: (value: string) => void; label?: string }
export declare function Segmented(props: SegmentedProps): React.ReactElement;

export interface CopilotMessage { from: 'you' | 'copilot'; text: React.ReactNode }
export interface CopilotSuggestion { label?: string; title: string; body?: string; actions?: { label: string; icon?: string }[] }
export interface CopilotPanelProps { title?: string; context?: string; messages?: CopilotMessage[]; suggestion?: CopilotSuggestion; placeholder?: string; footnote?: string; onClose?: () => void }
export declare function CopilotPanel(props: CopilotPanelProps): React.ReactElement;

export interface TabBarItem { id?: string; icon: string; label: string; badge?: number }
export interface TabBarProps { items: TabBarItem[]; active?: string; label?: string }
export declare function TabBar(props: TabBarProps): React.ReactElement;

declare global {
  interface Window {
    Cockpit: {
      Icon: typeof Icon; Button: typeof Button; Kbd: typeof Kbd; StatusPill: typeof StatusPill;
      KidAvatar: typeof KidAvatar; KidStack: typeof KidStack; NavItem: typeof NavItem; ItemRow: typeof ItemRow;
      EventCard: typeof EventCard; TextField: typeof TextField; Segmented: typeof Segmented;
      CopilotPanel: typeof CopilotPanel; TabBar: typeof TabBar; iconNames: string[];
    };
  }
}
