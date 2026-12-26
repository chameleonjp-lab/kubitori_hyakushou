const copy={
 ja:['設定','次の攻撃を隠す','次の攻撃を表示','通常','ランダム','赤の出陣は通常の攻撃順です。黒の出陣は敵の攻撃順が毎回変わり、右上の「次は」は出ません。'],
 en:['Settings','Hide next attack','Show next attack','Normal','Random','Red starts a normal run. Black shuffles the attacks on every run and hides the top-right preview.'],
 es:['Ajustes','Ocultar próximo ataque','Mostrar próximo ataque','Normal','Aleatorio','El botón rojo inicia una partida normal. Con el negro, el orden de los ataques cambia en cada partida y no hay aviso arriba a la derecha.'],
 'pt-BR':['Ajustes','Ocultar próximo ataque','Mostrar próximo ataque','Normal','Aleatório','O botão vermelho inicia uma partida normal. Com o preto, os ataques mudam de ordem a cada partida, sem prévia no canto superior direito.'],
 'zh-Hans':['设置','隐藏下次攻击','显示下次攻击','普通','随机','红色按钮为普通模式。黑色按钮为随机模式，每局敌人的攻击顺序都会改变，右上角不显示预告。'],
 fr:['Réglages','Masquer la prochaine attaque','Afficher la prochaine attaque','Normal','Aléatoire','Le bouton rouge lance une partie normale. Avec le bouton noir, les attaques changent d’ordre à chaque partie, sans aperçu en haut à droite.'],
 de:['Optionen','Nächsten Angriff ausblenden','Nächsten Angriff anzeigen','Normal','Zufall','Rot startet einen normalen Lauf. Bei Schwarz kommen die Angriffe jedes Mal in neuer Reihenfolge, ohne Vorschau oben rechts.'],
 ko:['설정','다음 공격 숨기기','다음 공격 표시','일반','무작위','빨간 버튼은 일반 모드입니다. 검은 버튼을 누르면 매번 공격 순서가 바뀌고 오른쪽 위 예고는 나오지 않습니다.'],
 ru:['Настройки','Скрыть следующую атаку','Показать следующую атаку','Обычный','Случайный','Красная кнопка запускает обычный забег. С чёрной кнопкой порядок атак каждый раз меняется, а подсказки справа вверху нет.'],
 it:['Opzioni','Nascondi prossimo attacco','Mostra prossimo attacco','Normale','Casuale','Il pulsante rosso avvia una partita normale. Con quello nero, gli attacchi cambiano ordine a ogni partita, senza avviso in alto a destra.'],
 'zh-Hant':['設定','隱藏下次攻擊','顯示下次攻擊','一般','隨機','紅色按鈕為普通模式。黑色按鈕為隨機模式，每局敵人的攻擊順序都會改變，右上角不顯示預告。'],
 id:['Setelan','Sembunyikan serangan berikutnya','Tampilkan serangan berikutnya','Normal','Acak','Tombol merah memulai permainan normal. Tombol hitam mengacak urutan serangan setiap kali bermain, tanpa petunjuk di kanan atas.'],
 tr:['Ayarlar','Sonraki saldırıyı gizle','Sonraki saldırıyı göster','Normal','Rastgele','Kırmızı düğme normal oyunu başlatır. Siyah düğmeyle her oyunda saldırı sırası değişir ve sağ üstte ipucu gösterilmez.'],
 vi:['Cài đặt','Ẩn đòn đánh tiếp theo','Hiện đòn đánh tiếp theo','Thường','Ngẫu nhiên','Nút đỏ bắt đầu lượt chơi thường. Với nút đen, thứ tự tấn công thay đổi mỗi lượt và không có gợi ý ở góc trên bên phải.'],
 th:['ตั้งค่า','ซ่อนการโจมตีถัดไป','แสดงการโจมตีถัดไป','ปกติ','สุ่ม','ปุ่มสีแดงเริ่มเกมแบบปกติ ปุ่มสีดำจะสุ่มลำดับการโจมตีใหม่ทุกครั้งโดยไม่มีคำใบ้ที่มุมขวาบน']
}
export function sortieText(locale){
 const [settings,hideNext,showNext,normal,random,help]=copy[locale]??copy.en
 return {settings,hideNext,showNext,normal,random,help}
}
