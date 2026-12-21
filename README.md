# Clip Arena

Türkçe arayüzlü, İngilizce sesli 10 soruluk yarışma. Node.js 22 veya üstü ve npm kullanın. Tüm komutları bu klasörden çalıştırın. macOS için Baslat.command web sitesini yerel ağa da açar. Yalnızca güvendiğiniz bir ağda kullanın.

```sh
npm ci
npm start
```

[Web uygulaması](http://127.0.0.1:7141) · [Marka kiti](http://127.0.0.1:7141/brand/) · [Teknik rapor](rapor/Rapor.md)

Hemen Oyna La Casa de Papel konulu karma bir pratik başlatır. Profil simgesinden adınızı değiştirin. Keşfet bölümünde yapım veya sanatçı seçip beceriyi ve oyun modunu belirleyin. Şıklara dokunun veya 1–4 tuşlarını kullanın. Ses başlamazsa sahneye dokunun. Her sonuç ekranında ifadeyi kaydedebilirsiniz. Gelişimim ve kelime defteri bu tarayıcıya aittir. Ortak sıralama son 10.000 oyunu saklar ve seçilen dönemdeki puanları oyuncu adına göre toplar. Jetonlar, avatar ve oyun geçmişi yerel tarayıcıda tutulur. Jetonlar bir başarı göstergesidir. Her 200 XP bir seviye kazandırır. Cihazlar arasında doğrulanmış hesap yoktur.

## Telefonda oynama

Aynı Wi-Fi ağında bilgisayardan `WEB_HOST=0.0.0.0 node server.mjs` çalıştırın. Terminalin gösterdiği ağ adresini telefonda açın. Oda Kur düğmesiyle oda açın ve QR kodla katıl bölümünü genişletin. Telefon kamerasıyla okutun. Telefonun bilgisayara erişebilmesi gerekir. İnternet üzerinden bağlantı için ayrı sunucu kurulmalıdır.

## Yerel ağ gösterimi

Aynı bilgisayarda açık eski sunucuyu önce Ctrl+C ile durdurun. Güvendiğiniz özel ağda sunucu bilgisayarında çalıştırın.

```sh
HOST=0.0.0.0 TCP_PORT=7140 PORT=7141 node server.mjs
```

Windows PowerShell için önce `$env:HOST="0.0.0.0"` ayarlayıp `node server.mjs` çalıştırın. Güvenlik duvarı izinleri yalnızca özel ağda 7140 ve 7141 için gerekli olabilir. Örnekteki IP yerine sunucunun Wi-Fi ayarlarında görünen yerel IPv4 adresini yazın. Diğer bilgisayara da proje klasörünü kopyalayın. TCP istemcisi yalnızca Node.js kullanır.

```sh
node client.mjs 192.168.1.50 7140 Ada
node client.mjs 192.168.1.50 7140 Ece
node client.mjs 192.168.1.50 7140 Can
```

Her komutu ayrı terminalde açın. Sunucu terminalinde `list` ile bağlantıları görün. `start SINIF` ile başlatın. A, B, C veya D yazıp Enter'a basın. macOS'ta yerel MP3 otomatik oynar. Diğer sistemlerde terminalde verilen medya bağlantısını açın. Bir web odasına girmek için istemci komutunun sonuna oda kodunu ekleyin.

Web oyuncuları http://192.168.1.50:7141 adresini kendi sunucu IP'leriyle açmalı. Arkadaşlarla kartından oda oluşturun, kodu paylaşın. İki kişi katılınca kurucu başlatabilir. Hızlı Eşleşme aynı içerik ve beceriyi seçmiş iki gerçek oyuncuyu birleştirir. İki ayrı tarayıcı profili kullanın veya farklı ad seçin. Bekleyen oda 15 dakika sonra kapanır.

## İçerik yönetimi

questions.txt satırları İngilizce cümle | Türkçe anlam | hedef kelime | anlam biçimindedir. Katalogda 41 başlık ve 410 sesli alıştırma vardır. Sıralama Katalog.md içindedir. İlk kaydın numarası 0. Her onlunun gramer kalıpları quiz.mjs içindeki rules dizisiyle eşleşir. Cümle değişince ses ve gramer bilgisini de güncelleyin.

Yerleşik örnekler özgün çizim, sentetik konuşma ve müzik bölümünde kısa sentezlenmiş akorlar içerir. Gerçek bir kaydı eklemek için kullanım izniniz olan kısa, cümleyle eşleşen H.264/AAC MP4 dosyasını örneğin public/video/0.mp4 olarak kaydedin. Sunucu o soru için otomatik olarak videoyu seçer. Önerilen uzunluk 2–6 saniye. Gerçek film ve şarkı kayıtları pakete dahil değildir. Yayından önce ses, font ve medya kullanım koşullarını doğrulayın.

## Test ve sınırlar

`npm test` 17940 ve 17941 portlarında yaklaşık bir dakika sürer. Kendi test sunucusunu açar. Ana sıralamayı değiştirmez.

Bu sürüm yerel gösterim içindir. İnternet yayını için HTTPS/WSS, yetkilendirme, trafik sınırları, kalıcı hesap veritabanı ve içerik izinleri gerekir. Ham TCP portunu açık internete yönlendirmeyin. Çoklu sunucu, ödeme, hesap senkronizasyonu ve CEFR seviye doğrulaması yoktur.
