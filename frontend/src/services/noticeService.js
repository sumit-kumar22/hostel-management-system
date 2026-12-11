import { apiRequest, USE_MOCKS } from './apiClient';
import { hmsStore, withDelay } from './hmsStore';

export const noticeService = {
  async listNotices({ type = 'ALL' } = {}) {
    if (!USE_MOCKS) {
      const qs = type && type !== 'ALL' ? `?type=${encodeURIComponent(type)}` : '';
      const data = await apiRequest(`/notices${qs}`);
      return (data.notices || []).map((n) => ({ ...n, id: n._id }));
    }

    let items = [...hmsStore.state.notices].sort((a, b) => Number(b.pinned) - Number(a.pinned));
    if (type && type !== 'ALL') items = items.filter((n) => n.type === type);
    return withDelay(items);
  },

  async createNotice({ type, title, body, targetAudience, pinned, expiresAt }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/notices', {
        method: 'POST',
        body: { type, title, body, targetAudience, pinned, expiresAt },
      });
      return data.notice;
    }

    const notice = {
      id: hmsStore.nextId('NTC'),
      hostelId: 'H1',
      type,
      title: title.trim(),
      body: body.trim(),
      targetAudience: targetAudience || 'All Residents & Staff',
      pinned: Boolean(pinned),
      publishedAt: new Date().toISOString(),
      expiresAt: expiresAt || null,
      publishedBy: actorName,
      acknowledgedByUserIds: [],
    };
    hmsStore.state.notices.unshift(notice);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'NOTICE_PUBLISHED',
      module: 'Notices',
      recordId: notice.id,
      summary: `Published ${type} notice: ${notice.title}`,
    });
    hmsStore.emit();
    return withDelay(notice);
  },

  async acknowledgeNotice(noticeId, userId, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/notices/${noticeId}/acknowledge`, { method: 'POST', body: {} });
      return data.notice;
    }

    const notice = hmsStore.state.notices.find((n) => n.id === noticeId);
    if (!notice) throw new Error('Notice not found.');
    if (!notice.acknowledgedByUserIds.includes(userId)) {
      notice.acknowledgedByUserIds.push(userId);
      hmsStore.appendAudit({
        actor: actorName,
        action: 'NOTICE_ACKNOWLEDGED',
        module: 'Notices',
        recordId: noticeId,
        summary: `Acknowledged notice "${notice.title}"`,
      });
      hmsStore.emit();
    }
    return withDelay(notice);
  },

  async listNotificationsForUser(userId) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/notifications');
      return (data.notifications || []).map((n) => ({ ...n, id: n._id }));
    }
    const items = hmsStore.state.notifications.filter((n) => n.userId === userId);
    return withDelay(items);
  },

  async markNotificationRead(notificationId) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/notifications/${notificationId}/read`, { method: 'PATCH', body: {} });
      return data.notification;
    }
    const item = hmsStore.state.notifications.find((n) => n.id === notificationId);
    if (item) {
      item.read = true;
      hmsStore.emit();
    }
    return withDelay(item);
  },
};
