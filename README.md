# TeraCity İşlem Rehberi

Belediye personeli için menü haritası ve adım adım işlem rehberi uygulaması.

- Bu depoda yalnız uygulamanın kodu durur. Menüler, rehberler ve hesaplar Supabase'dedir ve giriş yapmadan görülemez.
- `config.js` içindeki anahtar tarayıcıya açık (publishable) anahtardır. Gizli anahtar (service_role / secret) bu depoya **konmaz**.
- TeraCity'den alınan HTML, ekran görüntüsü veya yedek dosyaları bu depoya **konmaz**; depo herkese açıktır.
- `app.js`, `stil.css` veya `config.js` değişince `index.html` içindeki `?v=` numarasını artırın.
