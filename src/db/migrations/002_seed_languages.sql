-- Supported interface languages from the proposal.
INSERT INTO supported_languages (code, name, native_name, is_active, is_default, sort_order)
VALUES
  ('en', 'English', 'English', TRUE, TRUE, 1),
  ('vi', 'Vietnamese', 'Tiếng Việt', TRUE, FALSE, 2),
  ('th', 'Thai', 'ภาษาไทย', TRUE, FALSE, 3),
  ('km', 'Khmer', 'ខ្មែរ', TRUE, FALSE, 4),
  ('lo', 'Lao', 'ລາວ', TRUE, FALSE, 5),
  ('zh', 'Chinese', '中文', TRUE, FALSE, 6),
  ('es', 'Spanish', 'Español', TRUE, FALSE, 7),
  ('nl', 'Dutch', 'Nederlands', TRUE, FALSE, 8),
  ('de', 'German', 'Deutsch', TRUE, FALSE, 9),
  ('pt', 'Portuguese', 'Português', TRUE, FALSE, 10),
  ('fr', 'French', 'Français', TRUE, FALSE, 11)
ON CONFLICT (code) DO NOTHING;
