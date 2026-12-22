// Keep the native attachment path distinct from X's web composer.
const strings={
 ja:['共有先でXを選ぶと、戦績画像を渡せます。','Xの投稿画面を開く','リンクに戦績カードが付きます。画像を直接添付する場合は、コピーしてXに貼り付けてください。'],
 en:['Choose X in the share sheet to send the score image.','Open X composer','The link previews your score. To attach the image, copy and paste it into X.'],
 es:['Elige X al compartir para enviar la imagen del resultado.','Abrir editor de X','El enlace muestra tu resultado. Para adjuntar la imagen, cópiala y pégala en X.'],
 'pt-BR':['Escolha X para enviar a imagem do resultado.','Abrir postagem no X','O link mostra seu resultado. Para anexar a imagem, copie e cole no X.'],
 'zh-Hans':['在分享菜单选择 X，即可发送战绩图片。','打开 X 发帖页面','链接会预览战绩。要附上原图，请复制后粘贴到 X。'],
 fr:['Sélectionnez X pour partager le résultat en image.','Ouvrir la publication sur X','Le lien affiche votre score. Pour joindre l’image, copiez-la et collez-la dans X.'],
 de:['Wähle X im Teilen-Menü, um das Ergebnisbild zu senden.','Beitrag in X öffnen','Der Link zeigt dein Ergebnis. Kopiere das Bild und füge es in X ein, um es anzuhängen.'],
 ko:['공유 메뉴에서 X를 선택하면 전적 이미지를 보낼 수 있습니다.','X 게시물 작성 열기','링크에 전적이 표시됩니다. 이미지를 첨부하려면 복사한 뒤 X에 붙여넣으세요.'],
 ru:['Выберите X в меню отправки, чтобы передать изображение.','Открыть редактор X','Ссылка покажет ваш результат. Чтобы прикрепить картинку, скопируйте и вставьте её в X.'],
 it:['Scegli X dal menu di condivisione per inviare l’immagine.','Apri il post su X','Il link mostra il risultato. Per allegare l’immagine, copiala e incollala su X.'],
 'zh-Hant':['從分享選單選擇 X，即可傳送戰績圖片。','開啟 X 發文頁面','連結會預覽戰績。要附上原圖，請複製並貼到 X。'],
 id:['Pilih X di menu bagikan untuk mengirim gambar hasil.','Buka editor X','Tautan menampilkan skor. Untuk melampirkan gambar, salin dan tempel di X.'],
 tr:['Sonuç görselini göndermek için paylaş menüsünden X’i seç.','X gönderisini aç','Bağlantı skoru gösterir. Görsel eklemek için kopyalayıp X’e yapıştır.'],
 vi:['Chọn X trong bảng chia sẻ để gửi ảnh kết quả.','Mở bài đăng trên X','Liên kết hiển thị kết quả. Để đính kèm ảnh, hãy sao chép rồi dán vào X.'],
 th:['เลือก X จากเมนูแชร์เพื่อส่งภาพผลการเล่น','เปิดหน้าโพสต์บน X','ลิงก์จะแสดงคะแนน หากต้องการแนบภาพ ให้คัดลอกแล้ววางใน X']
}
export function shareLabels(locale){
 const [choose,composer,preview]=strings[locale]??strings.en
 return {choose,composer,preview}
}
