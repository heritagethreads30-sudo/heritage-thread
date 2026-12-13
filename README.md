# Heritage Thread

Existing Next.js 14 + Supabase storefront. This update preserves the current dark Heritage Thread design and adds product-image processing plus checkout and password-recovery repairs.

## Local setup

1. Keep your existing `.env.local` file private. If needed, copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to your Supabase project URL and publishable/anon key.
2. `NEXT_PUBLIC_SUPABASE_PRODUCT_IMAGES_BUCKET` defaults to `product-images`.
3. Run `npm install` after updating the project files. This installs the added `@huggingface/transformers` dependency.
4. Run `npm run dev` and open `http://localhost:3000`.

Never place a Supabase `service_role` or secret key in any `NEXT_PUBLIC_` variable or browser code. The image background-removal model runs locally in the administrator's browser; it does not require an AI-provider API key.

## Supabase SQL files — review and run manually

These files are not executed automatically by the website. Use Supabase SQL Editor and review each script before running it.

- `supabase/OLD_DO_NOT_RUN_schema.sql` is an obsolete schema and MUST NOT be run.
- `supabase/migrations/20261213_checkout_idempotency_and_order_admin.sql` installs the `place_order` RPC expected by `app/checkout/page.tsx`, adds a nullable idempotency key to `orders`, prevents duplicate checkout retries, and adds the admin order-status update policy. It is additive and preserves existing order rows. Run it once if the function is not already installed.
- `supabase/pending/place_order_and_order_admin.sql` is a superseded duplicate retained as a warning only. Do not run it; use the migration file above.
- `supabase/pending/product_image_storage.sql` creates the public `product-images` bucket if it does not exist and adds administrator-only upload/update/delete policies. If a bucket with this ID already exists as private, the script deliberately stops rather than making existing objects public. Review the bucket's contents and privacy before changing that setting.
- `supabase/diagnostics/verify_checkout_and_images.sql` is read-only. It displays the checkout RPC's argument names and permissions, the idempotency column, the Storage bucket, its policies and the admin order-status policy.

After running a SQL migration, the script sends a PostgREST schema reload notification. If checkout still reports a schema-cache error, confirm the function appears in the diagnostics output and refresh/reload the Supabase API schema before retrying.

## Product image processing

The admin product editor now supports:

- Pasting an HTTP/HTTPS image URL (the source host must allow browser CORS access).
- Uploading an image file directly from the computer.
- Adding multiple product photographs by using **Add an image** in the existing product editor; each image row can be processed separately.
- Comparing the original with the processed transparent preview.
- Keeping the original image, or approving the processed PNG.
- Uploading the approved result to the `product-images` Supabase Storage bucket and placing its public URL into the current product image row. Click **Save product** afterward to persist the image record.

Background removal uses Transformers.js and the MIT-licensed `onnx-community/BEN2-ONNX` model in the browser. The model card documents the `background-removal` pipeline and RawImage canvas output. On first use, the browser downloads approximately 219 MB of model weights from Hugging Face and caches them; later uses can reuse the cached model. A compatible WebGPU device is preferred, with a WebAssembly fallback. Processing speed and memory use depend on the administrator's computer and browser. This is a local open-model route, not a paid per-image API.

The processed cutout keeps the model's RGBA alpha channel, then the app adds one fixed subtle white halo that follows the garment silhouette. There are no glow controls. The processed output is PNG. Image files are limited to 10 MB and accepted types are PNG, JPEG, WebP and AVIF.

Some third-party image URLs block browser CORS requests. When that happens, download the image and use the direct file picker instead; the site cannot safely bypass another host's CORS policy from a static browser app without adding a separate proxy service.

The `product-images` bucket is intended for public storefront product images. Public buckets serve files to anyone with the public URL, while upload/update/delete access remains controlled by Storage policies. Do not store private customer documents in this bucket. Supabase's `getPublicUrl()` helper constructs a URL but does not verify that the bucket is public; check the bucket's `public` setting in Supabase if images upload but do not display.

## Checkout repair

The checkout page calls `public.place_order` with the named arguments `p_items`, `p_name`, `p_phone`, `p_state`, `p_city`, `p_address` and `p_instructions`. The migration above creates that exact RPC signature, verifies the signed-in customer, rejects blocked accounts, checks product release/stock, locks variants against concurrent overselling, recalculates prices from the database, writes order items and inventory movements, and uses a client request UUID to prevent duplicate orders on retry. The delivery fee is read from `site_settings` key `delivery_fee`; if it is missing or invalid, it defaults to zero.

The order is created as pending and unpaid. The current flow uses WhatsApp to confirm payment/delivery; it does not take online card payments.

## Password recovery

The login page now sends the recovery email to `/reset-password`, and that page handles the recovery session and saves a new password through Supabase Auth. In Supabase → Authentication → URL Configuration, allow:

- `http://localhost:3000/reset-password`
- Your deployed site's exact `/reset-password` URL (for example, `https://YOUR-SITE.pages.dev/reset-password`).

The recovery email template must use Supabase's standard recovery confirmation link. Test email delivery using a real test account after configuring the project's email provider. I cannot verify your live email provider or redirect allow-list from this source ZIP.

## Deployment

This app currently uses `output: 'export'`. Its storefront and recovery page are static and use Supabase directly from the browser with the publishable key. Cloudflare Pages static export uses `npm run build` with `out` as the build directory. If adding future server-side features or secret-backed APIs, host those separately (for example, as a Supabase Edge Function or Cloudflare Worker); do not put provider secrets in the static frontend.

## Validation performed on this ZIP

- TypeScript/TSX files were transpiled with the locally available TypeScript compiler to check for syntax errors.
- JavaScript configuration files passed `node --check`.
- A full Next.js dependency install/build and live Supabase tests were not possible in this container, so finish those checks on the laptop after running `npm install` and applying the reviewed SQL files.
