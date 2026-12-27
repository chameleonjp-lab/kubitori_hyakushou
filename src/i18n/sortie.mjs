const copy={
 ja:['設定','次の攻撃を隠す','次の攻撃を表示','通常','ランダム','赤は通常、黒は毎回攻撃順が変わります。どちらも設定で「次は」の表示を切り替えられます。'],
 en:['Settings','Hide next attack','Show next attack','Normal','Random','Red starts a normal run. Black shuffles attacks each time. The preview setting applies to both.'],
 es:['Ajustes','Ocultar próximo ataque','Mostrar próximo ataque','Normal','Aleatorio','Rojo inicia la partida normal y negro mezcla los ataques en cada partida. El ajuste de aviso se aplica a ambos modos.'],
 'pt-BR':['Ajustes','Ocultar próximo ataque','Mostrar próximo ataque','Normal','Aleatório','O vermelho inicia o modo normal e o preto embaralha os ataques a cada partida. A prévia é configurada para ambos.'],
 'zh-Hans':['设置','隐藏下次攻击','显示下次攻击','普通','随机','红色为普通模式，黑色每局随机排列攻击。两种模式共用下次攻击的提示设置。'],
 fr:['Réglages','Masquer la prochaine attaque','Afficher la prochaine attaque','Normal','Aléatoire','Le bouton rouge lance le mode normal. Le noir mélange les attaques à chaque partie. Le réglage de l’aperçu vaut pour les deux modes.'],
 de:['Optionen','Nächsten Angriff ausblenden','Nächsten Angriff anzeigen','Normal','Zufall','Rot startet den normalen Lauf. Schwarz mischt die Angriffe bei jedem Lauf neu. Die Vorschau gilt für beide Modi.'],
 ko:['설정','다음 공격 숨기기','다음 공격 표시','일반','무작위','빨간 버튼은 일반 모드, 검은 버튼은 매번 공격 순서가 바뀌는 모드입니다. 다음 공격 표시 설정은 두 모드에 모두 적용됩니다.'],
 ru:['Настройки','Скрыть следующую атаку','Показать следующую атаку','Обычный','Случайный','Красная кнопка запускает обычную игру. Чёрная каждый раз меняет порядок атак. Настройка подсказки действует в обоих режимах.'],
 it:['Opzioni','Nascondi prossimo attacco','Mostra prossimo attacco','Normale','Casuale','Il rosso avvia la modalità normale, il nero cambia l’ordine degli attacchi a ogni partita. La stessa impostazione di anteprima vale per entrambe.'],
 'zh-Hant':['設定','隱藏下次攻擊','顯示下次攻擊','一般','隨機','紅色為普通模式，黑色每局隨機排列攻擊。兩種模式共用下次攻擊的提示設定。'],
 id:['Setelan','Sembunyikan serangan berikutnya','Tampilkan serangan berikutnya','Normal','Acak','Tombol merah memulai permainan normal. Tombol hitam mengacak urutan serangan setiap kali bermain. Pengaturan petunjuk berlaku untuk keduanya.'],
 tr:['Ayarlar','Sonraki saldırıyı gizle','Sonraki saldırıyı göster','Normal','Rastgele','Kırmızı normal oyunu başlatır. Siyah her oyunda saldırıları karıştırır. Önizleme ayarı her iki modda da geçerlidir.'],
 vi:['Cài đặt','Ẩn đòn đánh tiếp theo','Hiện đòn đánh tiếp theo','Thường','Ngẫu nhiên','Nút đỏ bắt đầu chế độ thường. Nút đen đảo thứ tự tấn công mỗi lượt. Cài đặt gợi ý áp dụng cho cả hai chế độ.'],
 th:['ตั้งค่า','ซ่อนการโจมตีถัดไป','แสดงการโจมตีถัดไป','ปกติ','สุ่ม','ปุ่มสีแดงเริ่มเกมปกติ ปุ่มสีดำสุ่มลำดับการโจมตีใหม่ทุกครั้ง การตั้งค่าคำใบ้มีผลกับทั้งสองโหมด']
}
export function sortieText(locale){
 const [settings,hideNext,showNext,normal,random,help]=copy[locale]??copy.en
 return {settings,hideNext,showNext,normal,random,help}
}
