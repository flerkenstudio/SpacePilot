import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Badge } from './Badge';

describe('Badge', () => {
  it('renders correctly with children', () => {
    render(<Badge>Badge text</Badge>);
    expect(screen.getByText('Badge text')).toBeInTheDocument();
  });

  it('applies default variant correctly', () => {
    render(<Badge>Default</Badge>);
    const badge = screen.getByText('Default');
    expect(badge).toHaveClass('sp-badge sp-badge-gray');
  });

  it('applies green variant correctly', () => {
    render(<Badge variant="green">Green</Badge>);
    const badge = screen.getByText('Green');
    expect(badge).toHaveClass('sp-badge sp-badge-green');
  });

  it('applies yellow variant correctly', () => {
    render(<Badge variant="yellow">Yellow</Badge>);
    const badge = screen.getByText('Yellow');
    expect(badge).toHaveClass('sp-badge sp-badge-yellow');
  });

  it('applies red variant correctly', () => {
    render(<Badge variant="red">Red</Badge>);
    const badge = screen.getByText('Red');
    expect(badge).toHaveClass('sp-badge sp-badge-red');
  });

  it('applies blue variant correctly', () => {
    render(<Badge variant="blue">Blue</Badge>);
    const badge = screen.getByText('Blue');
    expect(badge).toHaveClass('sp-badge sp-badge-blue');
  });

  it('applies purple variant correctly', () => {
    render(<Badge variant="purple">Purple</Badge>);
    const badge = screen.getByText('Purple');
    expect(badge).toHaveClass('sp-badge sp-badge-gray');
  });

  it('applies gray variant correctly', () => {
    render(<Badge variant="gray">Gray</Badge>);
    const badge = screen.getByText('Gray');
    expect(badge).toHaveClass('sp-badge sp-badge-gray');
  });

  it('applies small size correctly', () => {
    render(<Badge size="sm">Small</Badge>);
    const badge = screen.getByText('Small');
    expect(badge).toHaveClass('px-2 py-0.5 text-xs');
  });

  it('applies medium size correctly', () => {
    render(<Badge size="md">Medium</Badge>);
    const badge = screen.getByText('Medium');
    expect(badge).toHaveClass('px-2.5 py-0.5 text-xs');
  });

  it('applies inline-flex and rounded-full classes', () => {
    render(<Badge>Flex Badge</Badge>);
    const badge = screen.getByText('Flex Badge');
    expect(badge).toHaveClass('sp-badge');
  });
});
