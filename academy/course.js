(()=> {
  document.querySelectorAll('[data-quiz]').forEach(form=>{
    form.addEventListener('submit',event=>{
      event.preventDefault();
      const feedback=form.querySelector('.feedback');
      const selected=form.querySelector('input[type="radio"]:checked');
      if(!selected){feedback.textContent='Выбери один ответ.';feedback.style.color='#f2c36b';return;}
      const correct=selected.value===form.dataset.answer;
      feedback.textContent=correct?'Верно! Отличная работа.':'Пока неверно. Перечитай урок и попробуй ещё раз.';
      feedback.style.color=correct?'#65e4ce':'#ff9b9b';
      if(correct){
        form.dataset.completed='true';
        form.querySelectorAll('input,button').forEach(control=>{control.disabled=true;});
        const progress=document.querySelector('[data-progress]');
        if(progress){
          const total=document.querySelectorAll('[data-quiz]').length;
          const done=document.querySelectorAll('[data-quiz][data-completed="true"]').length;
          progress.style.width=Math.round(done/total*100)+'%';
          const label=document.querySelector('[data-progress-label]');
          if(label)label.textContent=done+' из '+total+' проверок пройдено';
        }
      }
    });
  });
  const progress=document.querySelector('[data-progress]');
  if(progress){
    const total=document.querySelectorAll('[data-quiz]').length;
    const label=document.querySelector('[data-progress-label]');
    if(label)label.textContent='0 из '+total+' проверок пройдено';
  }
})();