import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';

export default function Welcome() {
  const navigate = useNavigate();

  const handleDemo = () => {
    api.loginDemoAccount();
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-bg flex flex-col px-6 pt-16 pb-8">
      {/* 品牌 + slogan */}
      <div className="flex-1 flex flex-col items-center justify-center text-center">
        <div className="w-20 h-20 rounded-[22px] bg-accent grid place-items-center shadow-card mb-6">
          <span className="text-white text-3xl font-bold tracking-tight">C</span>
        </div>
        <h1 className="text-2xl font-semibold text-text-primary">CosLink</h1>
        <p className="mt-2 text-[15px] text-text-secondary leading-relaxed">
          找同好、组阵容、约服务
          <br />
          一张阵容表把团片筹备串起来
        </p>

        {/* 示意图位 */}
        <div className="mt-8 w-full max-w-[300px] aspect-[4/3] rounded-card border border-dashed border-border bg-white grid place-items-center">
          <div className="text-center px-4">
            <div className="flex justify-center gap-2 mb-3">
              {['#3B82F6', '#F97316', '#14B8A6'].map((c, i) => (
                <div
                  key={i}
                  className="w-10 h-10 rounded-full border-2 border-white shadow-sm"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <p className="text-[12px] text-text-muted">阵容表示意：每个角色一个槽位</p>
          </div>
        </div>
      </div>

      {/* 主操作 */}
      <div className="space-y-3">
        <button
          onClick={() => navigate('/register')}
          className="w-full h-11 rounded-input bg-accent text-white text-[15px] font-medium active:opacity-80"
        >
          开始创建我的名片
        </button>
        <button
          onClick={handleDemo}
          className="w-full text-center text-[12px] text-text-muted underline underline-offset-2 active:text-text-secondary"
        >
          先用演示账号看看
        </button>
      </div>
    </div>
  );
}
