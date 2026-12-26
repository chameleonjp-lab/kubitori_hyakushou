const copy={
 ja:['設定','次の攻撃を隠す','次の攻撃を表示','通常','ランダム','1,000 mを突破すると黒の出陣が解放されます。敵の攻撃順は毎回変わり、右上の「次は」は出ません。'],
 en:['Settings','Hide next attack','Show next attack','Normal','Random','Clear 1,000 m to unlock the black button. Attacks come in a new order each run, without the top-right preview.'],
 es:['Ajustes','Ocultar próximo ataque','Mostrar próximo ataque','Normal','Aleatorio','Supera los 1.000 m para desbloquear el botón negro. El orden de los ataques cambia en cada partida y no hay aviso arriba a la derecha.'],
 'pt-BR':['Ajustes','Ocultar próximo ataque','Mostrar próximo ataque','Normal','Aleatório','Complete 1.000 m para liberar o botão preto. Os ataques mudam de ordem a cada partida, sem prévia no canto superior direito.'],
 'zh-Hans':['设置','隐藏下次攻击','显示下次攻击','普通','随机','突破1,000米后解锁黑色出阵按钮。每局敌人攻击顺序随机，右上角无预告。'],
 fr:['Réglages','Masquer la prochaine attaque','Afficher la prochaine attaque','Normal','Aléatoire','Parcourez 1 000 m pour débloquer le bouton noir. Les attaques changent d’ordre à chaque partie, sans aperçu en haut à droite.'],
 de:['Optionen','Nächsten Angriff ausblenden','Nächsten Angriff anzeigen','Normal','Zufall','Nach 1.000 m wird die schwarze Taste freigeschaltet. Die Angriffe kommen jedes Mal in neuer Reihenfolge, ohne Vorschau oben rechts.'],
 ko:['설정','다음 공격 숨기기','다음 공격 표시','일반','무작위','1,000m를 돌파하면 검은 출진 버튼이 열립니다. 매번 공격 순서가 바뀌고 오른쪽 위 예고는 나오지 않습니다.'],
 ru:['Настройки','Скрыть следующую атаку','Показать следующую атаку','Обычный','Случайный','Преодолейте 1 000 м, чтобы открыть чёрную кнопку. Порядок атак меняется в каждом забеге, без подсказки справа вверху.'],
 it:['Opzioni','Nascondi prossimo attacco','Mostra prossimo attacco','Normale','Casuale','Supera i 1.000 m per sbloccare il pulsante nero. Gli attacchi cambiano ordine a ogni partita, senza avviso in alto a destra.'],
 'zh-Hant':['設定','隱藏下次攻擊','顯示下次攻擊','一般','隨機','突破1,000公尺後解鎖黑色出陣按鈕。每局敵人的攻擊順序隨機，右上角沒有預告。'],
 id:['Setelan','Sembunyikan serangan berikutnya','Tampilkan serangan berikutnya','Normal','Acak','Tempuh 1.000 m untuk membuka tombol hitam. Urutan serangan diacak setiap kali bermain, tanpa petunjuk di kanan atas.'],
 tr:['Ayarlar','Sonraki saldırıyı gizle','Sonraki saldırıyı göster','Normal','Rastgele','Siyah düğmeyi açmak için 1.000 m koş. Her oyunda saldırı sırası değişir ve sağ üstte ipucu gösterilmez.'],
 vi:['Cài đặt','Ẩn đòn đánh tiếp theo','Hiện đòn đánh tiếp theo','Thường','Ngẫu nhiên','Vượt 1.000 m để mở nút đen. Mỗi lượt có thứ tự tấn công khác nhau và không có gợi ý ở góc trên bên phải.'],
 th:['ตั้งค่า','ซ่อนการโจมตีถัดไป','แสดงการโจมตีถัดไป','ปกติ','สุ่ม','วิ่งให้ครบ 1,000 เมตรเพื่อปลดล็อกปุ่มสีดำ ลำดับการโจมตีจะสุ่มใหม่ทุกครั้งโดยไม่มีคำใบ้ที่มุมขวาบน']
}
export function sortieText(locale){
 const [settings,hideNext,showNext,normal,random,help]=copy[locale]??copy.en
 return {settings,hideNext,showNext,normal,random,help}
}
