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
    expect(badge).toHaveClass('bg-surface-100');
    expect(badge).toHaveClass('text-surface-700');
  });

  it('applies green variant correctly', () => {
    render(<Badge variant="green">Green</Badge>);
    const badge = screen.getByText('Green');
    expect(badge).toHaveClass('bg-green-100');
    expect(badge).toHaveClass('text-green-800');
  });

  it('applies yellow variant correctly', () => {
    render(<Badge variant="yellow">Yellow</Badge>);
    const badge = screen.getByText('Yellow');
    expect(badge).toHaveClass('bg-yellow-100');
    expect(badge).toHaveClass('text-yellow-800');
  });

  it('applies red variant correctly', () => {
    render(<Badge variant="red">Red</Badge>);
    const badge = screen.getByText('Red');
    expect(badge).toHaveClass('bg-red-100');
    expect(badge).toHaveClass('text-red-800');
  });

  it('applies blue variant correctly', () => {
    render(<Badge variant="blue">Blue</Badge>);
    const badge = screen.getByText('Blue');
    expect(badge).toHaveClass('bg-blue-100');
    expect(badge).toHaveClass('text-blue-800');
  });

  it('applies purple variant correctly', () => {
    render(<Badge variant="purple">Purple</Badge>);
    const badge = screen.getByText('Purple');
    expect(badge).toHaveClass('bg-purple-100');
    expect(badge).toHaveClass('text-purple-800');
  });

  it('applies gray variant correctly', () => {
    render(<Badge variant="gray">Gray</Badge>);
    const badge = screen.getByText('Gray');
    expect(badge).toHaveClass('bg-surface-200');
    expect(badge).toHaveClass('text-surface-600');
  });

  it('applies small size correctly', () => {
    render(<Badge size="sm">Small</Badge>);
    const badge = screen.getByText('Small');
    expect(badge).toHaveClass('px-2');
    expect(badge).toHaveClass('py-0.5');
    expect(badge).toHaveClass('text-xs');
  });

  it('applies medium size correctly', () => {
    render(<Badge size="md">Medium</Badge>);
    const badge = screen.getByText('Medium');
    expect(badge).toHaveClass('px-2.5');
    expect(badge).toHaveClass('py-0.5');
    expect(badge).toHaveClass('text-xs');
  });

  it('applies dark mode styles correctly', () => {
    render(<Badge variant="green">Dark Green</Badge>);
    const badge = screen.getByText('Dark Green');
    expect(badge).toHaveClass('dark:bg-green-900/30');
    expect(badge).toHaveClass('dark:text-green-400');
  });

  it('applies inline-flex and rounded-full classes', () => {
    render(<Badge>Flex Badge</Badge>);
    const badge = screen.getByText('Flex Badge');
    expect(badge).toHaveClass('inline-flex');
    expect(badge).toHaveClass('items-center');
    expect(badge).toHaveClass('rounded-full');
    expect(badge).toHaveClass('font-medium');
  });
});