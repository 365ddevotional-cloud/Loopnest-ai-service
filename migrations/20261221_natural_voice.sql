CREATE TABLE IF NOT EXISTS natural_voice_memberships (
 firebase_uid text PRIMARY KEY, checkout_session_id text NOT NULL,
 subscription_id text UNIQUE, customer_id text, revoked boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS natural_voice_risks (customer_id text PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS natural_voice_books (
 id text PRIMARY KEY, product_id text NOT NULL, asset_sha256 text NOT NULL,
 title text NOT NULL, paragraphs jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(product_id,asset_sha256)
);
CREATE TABLE IF NOT EXISTS natural_voice_recordings (
 id text PRIMARY KEY, status text NOT NULL CHECK(status IN ('generating','ready','failed','queued')),
 object_key text, characters integer NOT NULL, script text NOT NULL,
 retry_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS natural_voice_positions (
 firebase_uid text NOT NULL, book_id text NOT NULL REFERENCES natural_voice_books(id),
 paragraph_id text NOT NULL, seconds double precision NOT NULL DEFAULT 0,
 speed double precision NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(firebase_uid,book_id)
);
