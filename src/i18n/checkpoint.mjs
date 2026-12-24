const copy={
 ja:['途中から再開　500 m','一時記録を保存','中陣（500 m）より再出陣'],
 en:['Resume at 500 m','Saved','Back in the fray from 500 m'],
 es:['Continuar desde 500 m','Guardado','De vuelta a la batalla desde los 500 m'],
 'pt-BR':['Retomar dos 500 m','Salvo','De volta à batalha a partir dos 500 m'],
 'zh-Hans':['从 500 米处继续','已存档','自中军（500 米）再度出阵'],
 fr:['Reprendre à 500 m','Sauvegardé','Retour au combat depuis les 500 m'],
 de:['Ab 500 m weiterspielen','Gespeichert','Bei 500 m zurück ins Gefecht'],
 ko:['500 m부터 이어하기','저장 완료','중진(500 m)에서 다시 출진'],
 ru:['Продолжить с 500 м','Сохранено','Снова в бой с рубежа 500 м'],
 it:['Riprendi da 500 m','Salvato','Di nuovo in battaglia dai 500 m'],
 'zh-Hant':['從 500 公尺處繼續','已存檔','自中軍（500 公尺）再度出陣'],
 id:['Lanjut dari 500 m','Tersimpan','Kembali bertempur dari 500 m'],
 tr:['500 m’den devam et','Kaydedildi','500 m’den yeniden savaşa'],
 vi:['Chơi tiếp từ 500 m','Đã lưu','Tái xuất trận từ mốc 500 m'],
 th:['เล่นต่อจาก 500 ม.','บันทึกแล้ว','กลับเข้าสู่ศึกจากระยะ 500 ม.']
}
export function campText(locale){
 const [resume,saved,note]=copy[locale]??copy.en
 return {resume,saved,note}
}
