'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { apiRequest } from '@/lib/client-api';
import { formatDateTime } from '@/lib/format';
import {
  POST_TYPE_LABELS,
  REACTION_EMOJI,
  REACTION_LABELS,
  REACTIONS,
  type FeedPage,
  type FeedPost,
  type ReactionType,
  type SocialComment,
} from '@/types/social';

const MAX_LEN = 2000;

const TYPE_STYLE: Record<FeedPost['post_type'], string> = {
  post: '',
  birthday: 'border-l-4 border-l-pink-400',
  anniversary: 'border-l-4 border-l-amber-400',
  welcome: 'border-l-4 border-l-emerald-400',
  employee_of_month: 'border-l-4 border-l-violet-500',
  announcement: 'border-l-4 border-l-brand-500',
};

export interface SocialFeedProps {
  initial: FeedPage;
  scope: 'all' | 'department';
  canManage: boolean;
  userName: string;
}

/** Bang tin: soan bai + danh sach bai + "Xem them" */
export function SocialFeed({ initial, scope, canManage, userName }: SocialFeedProps) {
  const { toast } = useFeedback();
  const [posts, setPosts] = useState<FeedPost[]>(initial.posts);
  const [cursor, setCursor] = useState<number | null>(initial.next_cursor);
  const [loadingMore, setLoadingMore] = useState(false);

  async function loadMore(): Promise<void> {
    if (!cursor) return;
    setLoadingMore(true);
    const res = await apiRequest<FeedPage>(`/api/social/posts?scope=${scope}&cursor=${cursor}`);
    setLoadingMore(false);
    if (!res.success) {
      toast(res.error, 'error');
      return;
    }
    setPosts((p) => [...p, ...res.data.posts.filter((n) => !p.some((x) => x.id === n.id))]);
    setCursor(res.data.next_cursor);
  }

  const replace = (post: FeedPost): void => setPosts((list) => list.map((p) => (p.id === post.id ? post : p)));
  const remove = (id: number): void => setPosts((list) => list.filter((p) => p.id !== id));

  return (
    <div className="space-y-4">
      <Composer userName={userName} onCreated={(p) => setPosts((list) => [p, ...list])} />
      <div className="space-y-4" data-tour="social-feed">
        {posts.length === 0 && <p className="card p-8 text-center text-sm text-slate-400">Chưa có bài viết nào. Hãy là người đầu tiên chia sẻ!</p>}
        {posts.map((p) => (
          <PostCard key={p.id} post={p} canManage={canManage} onChange={replace} onDeleted={remove} />
        ))}
      </div>
      {cursor && (
        <div className="text-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="rounded-md border border-slate-300 bg-white px-5 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-60"
          >
            {loadingMore ? 'Đang tải...' : 'Xem thêm'}
          </button>
        </div>
      )}
    </div>
  );
}

function Avatar({ name, system }: { name: string; system?: boolean }) {
  return (
    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
        system ? 'bg-amber-100 text-amber-700' : 'bg-brand-100 text-brand-700'
      }`}
      aria-hidden="true"
    >
      {system ? '🎉' : name.charAt(0).toUpperCase()}
    </span>
  );
}

function Composer({ userName, onCreated }: { userName: string; onCreated: (p: FeedPost) => void }) {
  const [content, setContent] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [deptOnly, setDeptOnly] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File | undefined): Promise<void> {
    if (!file) return;
    setUploading(true);
    setError(null);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/uploads', { method: 'POST', body: fd });
      const json = (await res.json()) as { success: boolean; data?: { url: string }; error?: string };
      if (json.success && json.data) setImage(json.data.url);
      else setError(json.error ?? 'Tải ảnh thất bại');
    } catch {
      setError('Tải ảnh thất bại');
    }
    setUploading(false);
  }

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!content.trim()) return;
    setSaving(true);
    setError(null);
    const res = await apiRequest<FeedPost>('/api/social/posts', 'POST', { content, image_url: image, department_only: deptOnly });
    setSaving(false);
    if (!res.success) {
      setError(res.details?.content?.[0] ?? res.error);
      return;
    }
    onCreated(res.data);
    setContent('');
    setImage(null);
    setDeptOnly(false);
  }

  return (
    <form onSubmit={submit} className="card p-4" data-tour="social-composer">
      <div className="flex gap-3">
        <Avatar name={userName} />
        <div className="flex-1">
          <label htmlFor="social-content" className="sr-only">
            Nội dung bài viết
          </label>
          <textarea
            id="social-content"
            value={content}
            onChange={(e) => setContent(e.target.value.slice(0, MAX_LEN))}
            rows={3}
            placeholder={`${userName}, bạn muốn chia sẻ điều gì với mọi người?`}
            className="input resize-y"
          />
          {image && (
            <div className="relative mt-2 inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt="Ảnh đính kèm" className="max-h-48 rounded-md border border-slate-200" />
              <button
                type="button"
                onClick={() => setImage(null)}
                className="absolute top-1 right-1 rounded-full bg-slate-900/70 px-2 text-xs text-white"
                aria-label="Gỡ ảnh"
              >
                ✕
              </button>
            </div>
          )}
          {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <label className="cursor-pointer rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100">
              📷 {uploading ? 'Đang tải ảnh...' : 'Thêm ảnh'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            </label>
            <label className="flex items-center gap-1.5 text-slate-600">
              <input type="checkbox" checked={deptOnly} onChange={(e) => setDeptOnly(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
              Chỉ phòng ban của tôi
            </label>
            <span className="ml-auto text-xs text-slate-400">
              {content.length}/{MAX_LEN}
            </span>
            <button
              type="submit"
              disabled={saving || uploading || !content.trim()}
              className="rounded-md bg-brand-600 px-4 py-1.5 font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? 'Đang đăng...' : 'Đăng'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

function PostCard({
  post,
  canManage,
  onChange,
  onDeleted,
}: {
  post: FeedPost;
  canManage: boolean;
  onChange: (p: FeedPost) => void;
  onDeleted: (id: number) => void;
}) {
  const { confirm, toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const system = post.author_user_id === null;
  const total = REACTIONS.reduce((s, r) => s + post.reaction_counts[r], 0);

  async function toggleReaction(r: ReactionType): Promise<void> {
    setBusy(true);
    const res = await apiRequest<FeedPost>(`/api/social/posts/${post.id}/reactions`, 'POST', { reaction: post.my_reaction === r ? null : r });
    setBusy(false);
    if (res.success) onChange(res.data);
    else toast(res.error, 'error');
  }

  async function remove(): Promise<void> {
    const ok = await confirm({
      title: 'Xóa bài viết',
      description: 'Bài viết cùng toàn bộ bình luận và lượt tương tác sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.',
      confirmLabel: 'Xóa bài viết',
      tone: 'danger',
    });
    if (!ok) return;
    const res = await apiRequest(`/api/social/posts/${post.id}`, 'DELETE');
    if (res.success) onDeleted(post.id);
    else toast(res.error, 'error');
  }

  async function togglePin(): Promise<void> {
    const res = await apiRequest(`/api/social/posts/${post.id}/pin`, 'POST', { is_pinned: !post.is_pinned });
    if (res.success) onChange({ ...post, is_pinned: !post.is_pinned });
    else toast(res.error, 'error');
  }

  const reactorTitle = (r: ReactionType): string => {
    const names = post.reactors.filter((x) => x.reaction === r).map((x) => x.name);
    return names.length ? `${REACTION_LABELS[r]}: ${names.join(', ')}` : REACTION_LABELS[r];
  };

  return (
    <article className={`card p-4 ${TYPE_STYLE[post.post_type]}`}>
      <header className="flex items-start gap-3">
        <Avatar name={post.author_name ?? 'H'} system={system} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            {system ? 'HRM' : post.author_name}
            {post.author_position && !system && <span className="ml-1 font-normal text-slate-500">· {post.author_position}</span>}
          </p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
            <span>{formatDateTime(post.created_at)}</span>
            {post.post_type !== 'post' && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">{POST_TYPE_LABELS[post.post_type]}</span>}
            <span>{post.target_department_name ? `🔒 ${post.target_department_name}` : '🌐 Toàn công ty'}</span>
            {post.is_pinned && <span className="text-brand-700">📌 Đã ghim</span>}
          </p>
        </div>
        <div className="flex gap-1 text-xs">
          {canManage && (
            <button type="button" onClick={togglePin} className="rounded px-2 py-1 text-slate-500 hover:bg-slate-100">
              {post.is_pinned ? 'Bỏ ghim' : 'Ghim'}
            </button>
          )}
          {post.can_delete && (
            <button type="button" onClick={remove} className="rounded px-2 py-1 text-red-600 hover:bg-red-50">
              Xóa
            </button>
          )}
        </div>
      </header>

      <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-slate-800">{post.content}</p>
      {post.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.image_url} alt="Ảnh trong bài viết" className="mt-3 max-h-96 rounded-lg border border-slate-200" />
      )}

      <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-slate-100 pt-2">
        {REACTIONS.map((r) => (
          <button
            key={r}
            type="button"
            disabled={busy}
            title={reactorTitle(r)}
            aria-pressed={post.my_reaction === r}
            onClick={() => toggleReaction(r)}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-sm transition ${
              post.my_reaction === r ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span aria-hidden="true">{REACTION_EMOJI[r]}</span>
            {post.reaction_counts[r] > 0 && <span className="text-xs tabular-nums">{post.reaction_counts[r]}</span>}
            <span className="sr-only">{REACTION_LABELS[r]}</span>
          </button>
        ))}
        <span className="ml-auto text-xs text-slate-500">
          {total > 0 && `${total} cảm xúc · `}
          <button type="button" onClick={() => setShowComments((s) => !s)} className="hover:text-brand-700 hover:underline">
            💬 {post.comment_count} bình luận
          </button>
        </span>
      </div>

      {showComments && <Comments post={post} onCountChange={(n) => onChange({ ...post, comment_count: n })} />}
    </article>
  );
}

function Comments({ post, onCountChange }: { post: FeedPost; onCountChange: (n: number) => void }) {
  const { confirm, toast } = useFeedback();
  const [comments, setComments] = useState<SocialComment[] | null>(null);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    void apiRequest<SocialComment[]>(`/api/social/posts/${post.id}/comments`).then((res) => {
      if (alive) setComments(res.success ? res.data : []);
    });
    return () => {
      alive = false;
    };
  }, [post.id]);

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!text.trim()) return;
    setSaving(true);
    const res = await apiRequest<SocialComment[]>(`/api/social/posts/${post.id}/comments`, 'POST', { content: text });
    setSaving(false);
    if (!res.success) {
      toast(res.error, 'error');
      return;
    }
    setComments(res.data);
    onCountChange(res.data.length);
    setText('');
  }

  async function remove(id: number): Promise<void> {
    const ok = await confirm({
      title: 'Xóa bình luận',
      description: 'Bình luận sẽ bị xóa vĩnh viễn khỏi bài viết. Thao tác này không thể hoàn tác.',
      confirmLabel: 'Xóa bình luận',
      tone: 'danger',
    });
    if (!ok) return;
    const res = await apiRequest(`/api/social/comments/${id}`, 'DELETE');
    if (!res.success) {
      toast(res.error, 'error');
      return;
    }
    const next = (comments ?? []).filter((c) => c.id !== id);
    setComments(next);
    onCountChange(next.length);
  }

  return (
    <div className="mt-3 space-y-2 rounded-md bg-slate-50 p-3">
      {comments === null && <p className="text-xs text-slate-400">Đang tải bình luận...</p>}
      {comments?.length === 0 && <p className="text-xs text-slate-400">Chưa có bình luận.</p>}
      {comments?.map((c) => (
        <div key={c.id} className="flex items-start gap-2 text-sm">
          <span className="font-medium text-slate-800">{c.user_name}</span>
          <span className="flex-1 whitespace-pre-line text-slate-700">{c.content}</span>
          <span className="shrink-0 text-[11px] text-slate-400">{formatDateTime(c.created_at).slice(0, 16)}</span>
          {c.can_delete && (
            <button type="button" onClick={() => remove(c.id)} className="shrink-0 text-[11px] text-red-600 hover:underline">
              Xóa
            </button>
          )}
        </div>
      ))}
      <form onSubmit={submit} className="flex gap-2 pt-1">
        <label htmlFor={`comment-${post.id}`} className="sr-only">
          Viết bình luận
        </label>
        <input
          id={`comment-${post.id}`}
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 1000))}
          placeholder="Viết bình luận..."
          className="input py-1.5"
        />
        <button
          type="submit"
          disabled={saving || !text.trim()}
          className="shrink-0 rounded-md bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50"
        >
          Gửi
        </button>
      </form>
    </div>
  );
}
