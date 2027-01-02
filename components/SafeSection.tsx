'use client';
// ส่วนเสริมของหน้าพัง → ซ่อนเฉพาะส่วนนั้น หน้าที่เหลือยังใช้ได้
import { Component, type ReactNode } from 'react';

export default class SafeSection extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error('[SafeSection]', e); }
  render() { return this.state.failed ? null : this.props.children; }
}
