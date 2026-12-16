import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from './Card';

describe('Card', () => {
  it('renders correctly with children', () => {
    render(<Card>Card content</Card>);
    expect(screen.getByText('Card content')).toBeInTheDocument();
  });

  it('applies hover styles when hover prop is true', () => {
    render(<Card hover>Hoverable</Card>);
    const card = screen.getByText('Hoverable').parentElement;
    expect(card).toHaveClass('hover:shadow-md');
  });

  it('applies padding variants correctly', () => {
    const { rerender } = render(<Card padding="none">No padding</Card>);
    expect(screen.getByText('No padding').parentElement).not.toHaveClass('p-4');
    expect(screen.getByText('No padding').parentElement).not.toHaveClass('p-6');
    expect(screen.getByText('No padding').parentElement).not.toHaveClass('p-8');

    rerender(<Card padding="sm">Small padding</Card>);
    expect(screen.getByText('Small padding').parentElement).toHaveClass('p-4');

    rerender(<Card padding="md">Medium padding</Card>);
    expect(screen.getByText('Medium padding').parentElement).toHaveClass('p-6');

    rerender(<Card padding="lg">Large padding</Card>);
    expect(screen.getByText('Large padding').parentElement).toHaveClass('p-8');
  });

  it('applies dark mode styles correctly', () => {
    render(<Card>Dark mode card</Card>);
    const card = screen.getByText('Dark mode card').parentElement;
    expect(card).toHaveClass('dark:bg-surface-900');
    expect(card).toHaveClass('dark:border-surface-700');
  });
});

describe('CardHeader', () => {
  it('renders correctly', () => {
    render(
      <Card>
        <CardHeader>Header content</CardHeader>
      </Card>
    );
    expect(screen.getByText('Header content')).toBeInTheDocument();
  });

  it('applies margin bottom', () => {
    render(
      <Card>
        <CardHeader>Header</CardHeader>
      </Card>
    );
    expect(screen.getByText('Header').parentElement).toHaveClass('mb-4');
  });
});

describe('CardTitle', () => {
  it('renders correctly with correct styling', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Card Title</CardTitle>
        </CardHeader>
      </Card>
    );
    const title = screen.getByText('Card Title');
    expect(title).toHaveClass('text-lg');
    expect(title).toHaveClass('font-semibold');
    expect(title).toHaveClass('text-surface-900');
  });
});

describe('CardDescription', () => {
  it('renders correctly with correct styling', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Title</CardTitle>
          <CardDescription>Description text</CardDescription>
        </CardHeader>
      </Card>
    );
    const desc = screen.getByText('Description text');
    expect(desc).toHaveClass('text-sm');
    expect(desc).toHaveClass('text-surface-500');
    expect(desc).toHaveClass('mt-1');
  });
});

describe('CardContent', () => {
  it('renders correctly', () => {
    render(
      <Card>
        <CardContent>Card content here</CardContent>
      </Card>
    );
    expect(screen.getByText('Card content here')).toBeInTheDocument();
  });
});

describe('CardFooter', () => {
  it('renders correctly with correct styling', () => {
    render(
      <Card>
        <CardContent>Content</CardContent>
        <CardFooter>Footer content</CardFooter>
      </Card>
    );
    const footer = screen.getByText('Footer content').parentElement;
    expect(footer).toHaveClass('mt-4');
    expect(footer).toHaveClass('pt-4');
    expect(footer).toHaveClass('border-t');
    expect(footer).toHaveClass('flex');
    expect(footer).toHaveClass('items-center');
    expect(footer).toHaveClass('gap-2');
  });
});