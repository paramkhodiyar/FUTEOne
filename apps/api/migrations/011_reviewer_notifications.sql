-- 011_reviewer_notifications.sql
-- Notify Reviewers when new pending changes arrive or a Designer submits rework for reapproval.

ALTER TABLE notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (
    type IN (
      'CHANGE_APPROVED',
      'CHANGE_REJECTED',
      'CHANGE_PENDING_REVIEW',
      'REAPPROVAL_REQUESTED'
    )
  );
