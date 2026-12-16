'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { isDemoModeActive } from '../../lib/demo/demo-service';
import {
  Search,
  BookOpen,
  Users,
  Sparkles,
  FileText,
  Command,
  ArrowRight,
  X,
} from 'lucide-react';

export type SearchCategory = 'ALL' | 'COURSE' | 'COMMUNITY' | 'INSIGHT' | 'ACTION';

export interface SearchItem {
  id: string;
  title: string;
  category: 'COURSE' | 'COMMUNITY' | 'INSIGHT' | 'ACTION';
  url: string;
  description: string;
  badge?: string;
  icon?: string;
}

export const GLOBAL_SEARCH_INDEX: SearchItem[] = [
  {
    id: 'course-distributed-systems',
    title: 'Distributed Systems & Raft Consensus',
    category: 'COURSE',
    url: '/courses/course-distributed-systems',
    description: 'Fault-tolerant consensus algorithms, replicated state machines, and RPC quorum logic.',
    badge: 'Graduate',
  },
  {
    id: 'course-quantum-mechanics',
    title: 'Quantum Mechanics & Hilbert Spaces',
    category: 'COURSE',
    url: '/courses/course-quantum-mechanics',
    description: 'Wave mechanics, linear algebra in infinite dimensions, and spin matrices.',
    badge: 'Advanced',
  },
  {
    id: 'course-computational-optics',
    title: 'Computational Optics & Wavefront Sensing',
    category: 'COURSE',
    url: '/courses/course-computational-optics',
    description: 'Diffraction integrals, Fourier optics, and adaptive phase reconstruction.',
    badge: 'Intermediate',
  },
  {
    id: 'comm-optics',
    title: 'Computational Optics Research Guild',
    category: 'COMMUNITY',
    url: '/communities/computational-optics',
    description: 'Peer discussions on Fourier optics, spatial light modulators, and interferometry.',
    badge: 'Community',
  },
  {
    id: 'comm-systems',
    title: 'Systems & Distributed Consensus Guild',
    category: 'COMMUNITY',
    url: '/communities/distributed-consensus',
    description: 'Live study rooms analyzing Paxos, Raft, and Byzantine Fault Tolerance implementations.',
    badge: 'Community',
  },
  {
    id: 'insight-raft-election',
    title: 'Visualizing Raft Leader Election & Heartbeats',
    category: 'INSIGHT',
    url: '/explore',
    description: 'Interactive simulation of randomized election timeouts and split-vote mitigation.',
    badge: 'Peer Reviewed',
  },
  {
    id: 'insight-wave-particle',
    title: 'Interferometry: Wave-Particle Duality in Action',
    category: 'INSIGHT',
    url: '/explore',
    description: 'Double-slit interference simulation with photon counting detectors.',
    badge: 'Research Note',
  },
  {
    id: 'action-ai-tutor',
    title: 'Open AI Socratic Learning Companion',
    category: 'ACTION',
    url: '/ai-assistant',
    description: 'Start an inquiry-driven Socratic dialog with prompt-shielded AI.',
    badge: 'Tool',
  },
  {
    id: 'action-creator-studio',
    title: 'Go to Creator Curriculum Builder',
    category: 'ACTION',
    url: '/creator',
    description: 'Design courses, organize modules, and configure subscription tiers.',
    badge: 'Workspace',
  },
  {
    id: 'action-notifications',
    title: 'Open Notification Center',
    category: 'ACTION',
    url: '/notifications',
    description: 'View mentions, peer endorsements, and study group invitations.',
    badge: 'Inbox',
  },
  {
    id: 'action-explore-feed',
    title: 'Browse Academic Feed & Insights',
    category: 'ACTION',
    url: '/explore',
    description: 'Read latest research notes, peer comments, and educational simulations.',
    badge: 'Explore',
  },
  {
    id: 'action-settings',
    title: 'Account & Language Settings',
    category: 'ACTION',
    url: '/settings',
    description: 'Configure appearance theme, interface language, and privacy controls.',
    badge: 'Settings',
  },
];

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('ALL');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setSelectedIndex(0);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  const demoEnabled = isDemoModeActive();
  const availableItems = demoEnabled
    ? GLOBAL_SEARCH_INDEX
    : GLOBAL_SEARCH_INDEX.filter((item) => item.category === 'ACTION');

  const filteredItems = availableItems.filter((item) => {
    if (category !== 'ALL' && item.category !== category) return false;
    if (!query.trim()) return true;
    const lower = query.toLowerCase();
    return (
      item.title.toLowerCase().includes(lower) ||
      item.description.toLowerCase().includes(lower) ||
      (item.badge || '').toLowerCase().includes(lower)
    );
  });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % (filteredItems.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % (filteredItems.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredItems[selectedIndex]) {
        router.push(filteredItems[selectedIndex].url);
        onClose();
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 px-4 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Palette"
    >
      <div
        className="w-full max-w-2xl bg-surface-card border border-surface-border rounded-2xl shadow-2xl overflow-hidden flex flex-col text-foreground"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="relative flex items-center px-4 py-3.5 border-b border-surface-border">
          <Search className="w-5 h-5 text-primary me-3 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Type a command, course, community, or insight..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            aria-label="Search query"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface-subtle transition-colors"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-surface-border bg-surface-elevated overflow-x-auto no-scrollbar text-xs">
          {(['ALL', 'COURSE', 'COMMUNITY', 'INSIGHT', 'ACTION'] as SearchCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                setSelectedIndex(0);
              }}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap ${
                category === cat
                  ? 'bg-primary text-primary-foreground'
                  : 'text-foreground-secondary hover:text-foreground hover:bg-surface-subtle'
              }`}
            >
              {cat === 'ALL' ? 'All Items' : cat.charAt(0) + cat.slice(1).toLowerCase() + 's'}
            </button>
          ))}
        </div>

        <div className="max-h-96 overflow-y-auto p-2 divide-y divide-surface-border/60" role="listbox">
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No matching results found for &quot;{query}&quot;
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={item.id}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    router.push(item.url);
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-start gap-3 p-3 rounded-xl cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50 border border-blue-200 dark:bg-indigo-950/60 dark:border-indigo-500/30'
                      : 'hover:bg-surface-subtle'
                  }`}
                >
                  <div className="mt-0.5 p-2 rounded-lg bg-surface-subtle text-primary shrink-0">
                    {item.category === 'COURSE' && <BookOpen className="w-4 h-4" />}
                    {item.category === 'COMMUNITY' && <Users className="w-4 h-4" />}
                    {item.category === 'INSIGHT' && <FileText className="w-4 h-4" />}
                    {item.category === 'ACTION' && <Sparkles className="w-4 h-4" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="text-sm font-semibold text-foreground truncate">{item.title}</h4>
                      {item.badge && (
                        <span className="px-1.5 py-0.5 text-[10px] font-medium bg-surface-subtle text-primary rounded border border-surface-border">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-1">{item.description}</p>
                  </div>
                  <ArrowRight
                    className={`w-4 h-4 mt-1 shrink-0 rtl:rotate-180 transition ${
                      isSelected ? 'text-primary translate-x-0.5' : 'text-muted-foreground'
                    }`}
                  />
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 bg-surface-elevated border-t border-surface-border flex items-center justify-between text-[11px] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="px-1 py-0.5 bg-surface-card rounded border border-surface-border font-mono">↑↓</kbd> Navigate
            </span>
            <span>
              <kbd className="px-1 py-0.5 bg-surface-card rounded border border-surface-border font-mono">↵</kbd> Select
            </span>
            <span>
              <kbd className="px-1 py-0.5 bg-surface-card rounded border border-surface-border font-mono">ESC</kbd> Close
            </span>
          </div>
          <div className="flex items-center gap-1 text-foreground-secondary">
            <Command className="w-3 h-3" />
            <span>Learnova Unified Index</span>
          </div>
        </div>
      </div>
    </div>
  );
}
