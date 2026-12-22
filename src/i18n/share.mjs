const hints={
 ja:'戦績画像をコピーしてXを開きます。投稿欄に貼り付けてください。',
 en:'Share on X copies your score image. Paste it into the post.',
 es:'Al compartir en X se copia la imagen del resultado. Pégala en la publicación.',
 'pt-BR':'Ao compartilhar no X, a imagem do resultado será copiada. Cole-a na postagem.',
 'zh-Hans':'分享到 X 时会复制战绩图片，请将图片粘贴到帖子中。',
 fr:'Le partage sur X copie votre résultat en image. Collez-le dans la publication.',
 de:'Beim Teilen auf X wird dein Ergebnisbild kopiert. Füge es in den Beitrag ein.',
 ko:'전적 이미지를 복사하고 X를 엽니다. 게시물에 붙여넣으세요.',
 ru:'При переходе в X изображение результата скопируется. Вставьте его в публикацию.',
 it:'La condivisione su X copia l’immagine del risultato. Incollala nel post.',
 'zh-Hant':'分享到 X 時會複製戰績圖片，請將圖片貼到貼文中。',
 id:'Berbagi ke X akan menyalin gambar hasil. Tempelkan gambar ke postingan.',
 tr:'X’te paylaşırken sonuç görselin kopyalanır. Görseli gönderiye yapıştır.',
 vi:'Khi chia sẻ lên X, ảnh kết quả sẽ được sao chép. Hãy dán ảnh vào bài đăng.',
 th:'การแชร์บน X จะคัดลอกภาพผลการเล่น ให้วางภาพในโพสต์'
}
export const shareHint=locale=>hints[locale]??hints.en
