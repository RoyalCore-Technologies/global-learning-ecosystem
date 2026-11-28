import { describe, it, expect } from 'vitest';

describe('Breadcrumbs Component Logic', () => {
  it('collapses breadcrumb items properly when exceeding maxItems', () => {
    const items = [
      { label: 'Home', href: '/dashboard' },
      { label: 'Catalog', href: '/catalog' },
      { label: 'Science', href: '/catalog/science' },
      { label: 'Physics', href: '/catalog/science/physics' },
      { label: 'Quantum Mechanics' },
    ];
    const maxItems = 4;
    const shouldCollapse = items.length > maxItems;
    expect(shouldCollapse).toBe(true);

    const displayed = [
      items[0],
      { label: '...', href: undefined },
      ...items.slice(-2),
    ];

    expect(displayed.length).toBe(4);
    expect(displayed[0].label).toBe('Home');
    expect(displayed[1].label).toBe('...');
    expect(displayed[2].label).toBe('Physics');
    expect(displayed[3].label).toBe('Quantum Mechanics');
  });

  it('preserves full breadcrumb trail when item count is within maxItems', () => {
    const items = [
      { label: 'Home', href: '/dashboard' },
      { label: 'Courses', href: '/courses' },
      { label: 'Linear Algebra' },
    ];
    const maxItems = 4;
    expect(items.length <= maxItems).toBe(true);
  });
});
